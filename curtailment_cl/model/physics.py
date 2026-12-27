"""Estimator A: irradiance -> plane of array -> cell temperature -> power."""
import numpy as np
import pandas as pd
import pvlib

from ..config import ALBEDO, FIXED_TILT, GAMMA, GCR, MAX_ANGLE

MOUNTS = ("tracker", "fixed")


def sun_position(index, lat, lon, altitude=1200):
    """Solar position at the middle of each hour. `index` is the UTC end of the hour."""
    mid = index - pd.to_timedelta(30, unit="min")
    s = pvlib.solarposition.get_solarposition(mid.tz_localize("UTC"), lat, lon, altitude)
    return s.set_index(index)[["apparent_zenith", "azimuth"]]


def specific_power(d, sun, mount):
    """MW per MW of DC capacity, before losses and before the inverter limit."""
    if mount == "tracker":
        t = pvlib.tracking.singleaxis(sun.apparent_zenith, sun.azimuth, 0, 0, MAX_ANGLE, True, GCR)
        tilt, azimuth, aoi = t.surface_tilt.fillna(0), t.surface_azimuth.fillna(180), t.aoi.fillna(90)
    else:
        tilt, azimuth = FIXED_TILT, 0
        aoi = pvlib.irradiance.aoi(tilt, azimuth, sun.apparent_zenith, sun.azimuth)
    extra = pd.Series(np.asarray(pvlib.irradiance.get_extra_radiation(d.index)), d.index)
    poa = pvlib.irradiance.get_total_irradiance(tilt, azimuth, sun.apparent_zenith, sun.azimuth, d.dni, d.ghi, d.dhi,
                                                dni_extra=extra, albedo=ALBEDO, model="haydavies")
    e = (poa.poa_direct.clip(lower=0) * pvlib.iam.physical(aoi) + poa.poa_diffuse).fillna(0)
    cell = pvlib.temperature.faiman(e, d.T2M, d.WS10M)
    return (e / 1000 * (1 + GAMMA * (cell - 25))).clip(lower=0).where(sun.apparent_zenith < 90, 0)


def fit_scale(units, y, cap):
    """Mount type and effective DC capacity that minimise the absolute error against output y.
    One number per plant: it absorbs module capacity, bifacial gain, soiling and wiring losses."""
    best = None
    for mount in MOUNTS:
        u, lo, hi = units[mount], 0.4 * cap, 3.0 * cap
        for _ in range(3):
            grid = np.linspace(lo, hi, 25)
            err = [np.abs(np.minimum(k * u, cap) - y).mean() for k in grid]
            i = int(np.argmin(err))
            lo, hi = grid[max(i - 1, 0)], grid[min(i + 1, 24)]
        if best is None or err[i] < best[0]:
            best = (err[i], mount, grid[i])
    return best[1], best[2]
