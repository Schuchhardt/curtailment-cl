"""Estimator A: irradiance -> plane of array -> cell temperature -> power."""
import numpy as np
import pandas as pd
import pvlib

from ..config import ALBEDO, CLOUD_CLEARNESS, CLOUD_FACTOR, GAMMA, MONTHS_MEMORY, RATIOS, SHAPES, SHIFTS, STEPS


def sun_position(index, lat, lon, altitude=1200):
    """Solar position at the middle of each hour. `index` is the UTC end of the hour."""
    mid = index - pd.to_timedelta(30, unit="min")
    s = pvlib.solarposition.get_solarposition(mid.tz_localize("UTC"), lat, lon, altitude)
    return s.set_index(index)[["apparent_zenith", "azimuth"]]


def clear_sky_ghi(index, lat, lon):
    """Clear-sky irradiance in the middle of each hour, with the altitude and the monthly turbidity that pvlib tabulates for the place.
    `index` is the UTC end of the hour."""
    mid = pd.DatetimeIndex(index) - pd.to_timedelta(30, unit="min")
    place = pvlib.location.Location(lat, lon, altitude=max(pvlib.location.lookup_altitude(lat, lon), 0))
    return place.get_clearsky(mid.tz_localize("UTC"), model="ineichen").ghi.values


def under_cloud(d, lat, lon):
    """The same hours with the satellite's excess under cloud taken out. It depends on the sky alone: not on price, date or plant."""
    clear = clear_sky_ghi(d.index, lat, lon)
    clearness = np.where(clear > 10, d.ghi / np.maximum(clear, 10), 1)
    return d.assign(**{c: d[c] * np.interp(clearness, CLOUD_CLEARNESS, CLOUD_FACTOR) for c in ("ghi", "dni", "dhi")})


def fine_weather(d, lat, lon, altitude=1200):
    """Ten-minute series: (weather, sun). Each hourly irradiance value is spread along the clear-sky curve inside its own hour,
    so the hourly mean is kept. One sun position per hour is wrong near sunrise, and it hides short inverter clipping."""
    mid = d.index.values[:, None] - np.timedelta64(60, "m") + np.timedelta64(5, "m") + np.arange(STEPS) * np.timedelta64(10, "m")
    index = pd.DatetimeIndex(mid.ravel())
    utc = index.tz_localize("UTC")
    sun = pvlib.solarposition.get_solarposition(utc, lat, lon, altitude).set_index(index)[["apparent_zenith", "azimuth"]]
    clear = pvlib.location.Location(lat, lon, altitude=altitude).get_clearsky(utc, model="ineichen", linke_turbidity=2.5)
    w = pd.DataFrame(index=index)
    for c in ("ghi", "dni", "dhi"):
        x = clear[c].values.reshape(-1, STEPS)
        w[c] = (np.where(x.mean(1) > 1, d[c].values / np.maximum(x.mean(1), 1), 0).clip(0)[:, None] * x).ravel()
    for c in ("T2M", "WS10M"):
        w[c] = np.repeat(d[c].values, STEPS)
    return w, sun


def specific_power(d, sun, mount, *shape):
    """MW per MW of DC capacity, before losses and before the inverter limit. shape: ground cover ratio and largest angle of a
    tracker, or tilt of a fixed array."""
    if mount == "tracker":
        gcr, angle = shape or (0.35, 55)
        t = pvlib.tracking.singleaxis(sun.apparent_zenith, sun.azimuth, 0, 0, angle, True, gcr)
        tilt, azimuth, aoi = t.surface_tilt.fillna(0), t.surface_azimuth.fillna(180), t.aoi.fillna(90)
    else:
        tilt, azimuth = (shape or (20,))[0], 0
        aoi = pvlib.irradiance.aoi(tilt, azimuth, sun.apparent_zenith, sun.azimuth)
    extra = pd.Series(np.asarray(pvlib.irradiance.get_extra_radiation(d.index)), d.index)
    poa = pvlib.irradiance.get_total_irradiance(tilt, azimuth, sun.apparent_zenith, sun.azimuth, d.dni, d.ghi, d.dhi,
                                                dni_extra=extra, albedo=ALBEDO, model="haydavies")
    e = (poa.poa_direct.clip(lower=0) * pvlib.iam.physical(aoi) + poa.poa_diffuse).fillna(0)
    cell = pvlib.temperature.faiman(e, d.T2M, d.WS10M)
    return (e / 1000 * (1 + GAMMA * (cell - 25))).clip(lower=0).where(sun.apparent_zenith < 90, 0)


def candidates(d, lat, lon):
    """{(mount, shape, shift in minutes): specific power, hours x ten-minute steps} for every design a plant may have. The shift
    stands for what one point and one flat field cannot show: slope, horizon, and offsets between the two clocks."""
    w, sun = fine_weather(d, lat, lon)
    out = {}
    for mount, shapes in SHAPES.items():
        for shape in shapes:
            u = np.nan_to_num(specific_power(w, sun, mount, *shape).values)
            for minutes in SHIFTS:
                out[mount, shape, minutes] = np.roll(u, -minutes // 10).reshape(-1, STEPS).astype("float32")
    return out


def output(u, k):
    """Hourly output, as a share of the inverter limit, of a plant with k MW of DC per MW of inverter."""
    return np.minimum(k * u, 1).mean(axis=1)


class Calibration:
    """Design and DC/AC ratio of one plant by least absolute error. The errors are kept by month, so that each month can be
    estimated from the others, the nearest ones weighing most (soiling, repairs and new modules change a plant)."""

    def __init__(self, units, y, month, cap):
        self.names, self.y, self.month, self.months = list(units), y / cap, month, sorted(set(month))
        self.u = np.stack([units[n] for n in self.names])
        self.error = np.zeros((len(self.months), len(self.names), len(RATIOS)))
        first = [np.flatnonzero(month == m) for m in self.months]
        for j, k in enumerate(RATIOS):
            e = np.abs(np.minimum(k * self.u, 1).mean(axis=2) - self.y)
            for i, at in enumerate(first):
                self.error[i, :, j] = e[:, at].sum(axis=1)

    def weights(self, left_out):
        n = [int(m[:4]) * 12 + int(m[5:]) for m in (*self.months, left_out)]
        return np.where(np.array(self.months) == left_out, 0, np.exp(-np.abs(np.array(n[:-1]) - n[-1]) / MONTHS_MEMORY))

    def fit(self, left_out):
        """(design, DC/AC ratio) for one month, without using it."""
        w = self.weights(left_out)
        i, j = np.unravel_index(np.tensordot(w, self.error, 1).argmin(), self.error.shape[1:])
        each = w[np.searchsorted(self.months, self.month)]
        grid = np.linspace(RATIOS[max(j - 1, 0)], RATIOS[min(j + 1, len(RATIOS) - 1)], 13)
        best = np.argmin([(each * np.abs(output(self.u[i], k) - self.y)).sum() for k in grid])
        return self.names[i], grid[best]
