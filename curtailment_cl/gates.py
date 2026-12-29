"""The four validation gates. Pure functions over the dataset, so that CI runs them on a frozen sample."""
import numpy as np
import pandas as pd
import statsmodels.api as sm

from .config import FLEET_SHARE, GATE3_TOLERANCE, LIMITS, PRICE_FREE
from .model import physics


def score(error_pct):
    e = np.asarray(error_pct, float)
    return {"hours": len(e), "rmse": round(float(np.sqrt((e**2).mean())), 2), "mae": round(float(np.abs(e).mean()), 2),
            "bias": round(float(e.mean()), 2)}


def within(s):
    return bool(s["rmse"] <= LIMITS["rmse"] and s["mae"] <= LIMITS["mae"] and abs(s["bias"]) <= LIMITS["bias"])


def join(h, plants, drop=()):
    """Hours with an estimate, next to what is known of their plant. `drop` leaves out columns that the caller does not read: the
    whole country takes gigabytes."""
    cols = ["plant_id", "name", "observed_capacity_mw", "storage_coupled", "in_registry", "comparable", "lat", "lon", "zone"]
    d = h.loc[h.available_mwh.notna(), [c for c in h if c not in drop]].merge(plants[cols], on="plant_id").rename(columns={"observed_capacity_mw": "cap"})
    num = d.select_dtypes("float32").columns
    for c in num:
        d[c] = d[c].astype("float64")
    return d


def fleet_error(x):
    """Error of the sum over plants, hour by hour, % of their capacity. Only hours when at least a quarter of the fleet
    capacity is unrestricted: a single plant is not a fleet."""
    a = x.groupby("time_utc").agg(e=("available_mwh", "sum"), g=("injected_mwh", "sum"), c=("cap", "sum"))
    return ((a.e - a.g) / a.c * 100)[a.c >= FLEET_SHARE * x.drop_duplicates("plant_id").cap.sum()]


def gate1(d):
    """Unrestricted hours: does the estimate reproduce generation? Fleet (as in Norma Tecnica table 4) and per plant."""
    f = d[d.status == "unrestricted"]
    a = fleet_error(f)
    fleet = score(a)
    months = {m: score(x) for m, x in a.groupby(pd.DatetimeIndex(a.index).strftime("%Y-%m"))}
    per = {int(i): score((x.available_mwh - x.injected_mwh) / x.cap * 100) for i, x in f.groupby("plant_id")}
    ok = [i for i, s in per.items() if within(s)]
    # Two checks on the choice of hours: midday only, and with the partial-outage days put back
    r = d[(d.status == "reduced") & (d.registry_mwh.fillna(0) <= 0) & (d.price_usd_mwh > PRICE_FREE)]
    return {"fleet": fleet, "fleet_midday": score(fleet_error(f[f.hour.between(11, 16)])),
            "fleet_with_reduced_days": score(fleet_error(pd.concat([f, r]))), "months": months, "injected_over_estimate": round(float(f.injected_mwh.sum() / f.available_mwh.sum()), 3),
            "plants_tested": len(per), "plants_passed": len(ok),
            "median_plant_mae": round(float(np.median([s["mae"] for s in per.values()])), 2),
            "passed_plant_ids": sorted(ok), "pass": within(fleet) and all(within(s) for s in months.values())}


def clear_sky_ghi(d):
    """Clear-sky irradiance at every plant and hour."""
    out = pd.Series(np.nan, d.index)
    for _, x in d.groupby("plant_id"):
        out.loc[x.index] = physics.clear_sky_ghi(x.time_utc, x.lat.iloc[0], x.lon.iloc[0])
    return out


def clear_hours(d):
    """Daylight hours with a sky close to the clear one, in plants that were working."""
    x = d[(d.zenith < 80) & ~d.status.isin(["night", "outage", "reduced"])].copy()
    x["kc"] = x.ghi / clear_sky_ghi(x)
    return x[x.kc.between(0.9, 1.15)]


def gate2(d):
    """Clear hours: do the physical and the empirical estimators agree? The empirical one is an upper envelope (95 % quantile) of real
    output, so it is compared with the same envelope of the physical estimate. `against_central_estimate` is the version 1 test."""
    x = clear_hours(d)
    s = x[["envelope_mwh", "model_envelope_mwh", "available_mwh", "cap"]].groupby(x.time_utc).sum()
    fleet = score((s.envelope_mwh - s.model_envelope_mwh) / s.cap * 100)
    return {"plant_hours": score((x.envelope_mwh - x.model_envelope_mwh) / x.cap * 100), "fleet": fleet,
            "against_central_estimate": score((s.envelope_mwh - s.available_mwh) / s.cap * 100),
            "pass": fleet["mae"] <= LIMITS["mae"] and abs(fleet["bias"]) <= LIMITS["bias"]}


def gate3(d):
    """Hours with a registry entry: total physical gap over the period against the registry. Catches unit errors, not clock errors."""
    x = d[(d.status == "registry") & d.comparable]
    g = x.groupby(x.date.str[:7])
    t = pd.DataFrame({"registry_gwh": g.registry_mwh.sum(), "physical_gwh": g.available_mwh.sum() - g.injected_mwh.sum()}) / 1e3
    tot = t.sum()
    r = tot.physical_gwh / tot.registry_gwh
    return {"months": t.round(1).to_dict("index"), "registry_gwh": round(float(tot.registry_gwh), 1),
            "physical_gwh": round(float(tot.physical_gwh), 1), "ratio": round(float(r), 3),
            "months_outside_tolerance": int(((t.physical_gwh / t.registry_gwh - 1).abs() > GATE3_TOLERANCE).sum()),
            "monthly_correlation": round(float(t.corr().iloc[0, 1]), 3),
            "plants": int(x.plant_id.nunique()), "tolerance": GATE3_TOLERANCE, "pass": bool(abs(r - 1) <= GATE3_TOLERANCE)}


def gap_hours(d):
    """Hours that gate 4 compares, with the gap in % of capacity."""
    x = d[d.comparable & d.status.isin(["zero_price", "unrestricted"]) & (d.available_mwh > 0.15 * d.cap)].copy()
    x["y"], x["month"] = (x.available_mwh - x.injected_mwh) / x.cap * 100, x.date.str[:7]
    return x


def groups(x):
    """The plants in the registry, the control plants, and the half of these (odd plant id) that took no part in the cloud curve."""
    return (("curtailable", x.in_registry), ("placebo", ~x.in_registry), ("placebo_held_out", ~x.in_registry & (x.plant_id % 2 == 1)))


def matched_hours(x, high=30, cell=("plant_id", "month", "hour")):
    """How much matched_gap has to go on: cells with both kinds of hours, and the hours in them."""
    cell = list(cell)
    a = x[x.status == "zero_price"].groupby(cell).size()
    b = x[(x.status == "unrestricted") & (x.price_usd_mwh > high)].groupby(cell).size()
    j = pd.concat([a.rename("a"), b.rename("b")], axis=1, join="inner")
    return {"cells": len(j), "zero_price_hours": int(j.a.sum()), "high_price_hours": int(j.b.sum())}


def matched_gap(x, high=30, cell=("plant_id", "month", "hour")):
    """Mean difference of (available - injected)/capacity between zero-price and high-price hours without registry entry,
    within the same plant, month and hour of day. Model errors tied to season, hour or plant cancel out."""
    cell = list(cell)
    a = x[x.status == "zero_price"].groupby(cell).y.agg(["mean", "size"])
    b = x[(x.status == "unrestricted") & (x.price_usd_mwh > high)].groupby(cell).y.agg(["mean", "size"])
    j = a.join(b, lsuffix="0", rsuffix="1", how="inner")
    if j.empty:
        return np.nan
    return float(np.average(j.mean0 - j.mean1, weights=np.minimum(j.size0, j.size1)))


def draw_days(rng, n, block):
    """Positions of n resampled days, in runs of `block` consecutive days. Weather lasts several days, so single days give
    intervals that are too narrow."""
    start = rng.integers(0, n, -(-n // block))
    return ((start[:, None] + np.arange(block)) % n).ravel()[:n]


def matched_gap_interval(x, n=200, seed=0, block=1, high=30, cell=("plant_id", "month", "hour")):
    """90 % interval of matched_gap over resampled days. A day drawn k times weighs k, which equals repeating its rows."""
    rng = np.random.default_rng(seed)
    day, days = pd.factorize(x.date, sort=True)
    code = x.groupby(list(cell)).ngroup().values
    size, y = code.max() + 1, x.y.values
    groups = [np.flatnonzero(m) for m in (x.status == "zero_price", (x.status == "unrestricted") & (x.price_usd_mwh > high))]
    v = []
    for _ in range(n):
        w = np.bincount(draw_days(rng, len(days), block), minlength=len(days))[day].astype(float)
        (n0, s0), (n1, s1) = ((np.bincount(code[i], w[i], size), np.bincount(code[i], w[i] * y[i], size)) for i in groups)
        both = (n0 > 0) & (n1 > 0)
        v.append(np.average(s0[both] / n0[both] - s1[both] / n1[both], weights=np.minimum(n0, n1)[both]) if both.any() else np.nan)
    return [round(float(q), 2) for q in np.nanquantile(v, [0.05, 0.95])]


def gate4(d, n=200):
    """Is the unregistered gap a model artefact? Small distributed plants (PMGD) face the same sun and the same model but
    are not in the registry: they are the placebo. (In November 2026 some were capped after a fault: METHOD.md.) A real effect shows in the curtailable plants only. The placebo has to
    hold twice: on all of them, and on the half (odd plant id) that took no part in learning the cloud curve."""
    x = gap_hours(d)
    slim = x[["plant_id", "date", "month", "hour", "status", "price_usd_mwh", "y"]].assign(
        sky=(x.ghi / clear_sky_ghi(x)).clip(0, 1.2).round(1))
    out = {}
    for name, sel in groups(x):
        s = slim[sel]
        out[name] = {"gap_pct_capacity": round(matched_gap(s), 2), "interval_90": matched_gap_interval(s, n),
                     "interval_90_weekly_blocks": matched_gap_interval(s, n, block=7),   # reported, not used to pass
                     "gap_same_cloudiness_pct": round(matched_gap(s, cell=("plant_id", "month", "hour", "sky")), 2),   # idem
                     "plants": int(s.plant_id.nunique())}
    # Reported, not used to pass: a group can include zero because its zones err in opposite directions
    out["placebo_by_zone"] = {z: {"gap_pct_capacity": round(matched_gap(s), 2), "interval_90": matched_gap_interval(s, n), "plants": int(s.plant_id.nunique())}
                              for z, s in slim[~x.in_registry].groupby(x.zone[~x.in_registry])}
    s = x[x.in_registry]
    kt = s.ghi / clear_sky_ghi(s)
    model = pd.DataFrame({"clearness": kt, "zenith": s.zenith, "zenith2": s.zenith**2, "temp": s.T2M}).fillna(1)
    system = pd.DataFrame({"zero_price": (s.status == "zero_price").astype(float), "price": s.price_usd_mwh.clip(0, 200)})
    base = s.y - s.groupby("plant_id").y.transform("mean")

    def r2(X):
        return float(sm.OLS(base.values, sm.add_constant(X.values)).fit().rsquared)
    full = r2(pd.concat([model, system], axis=1))
    out["r2_model_variables_only"], out["r2_system_variables_only"] = round(r2(model), 4), round(r2(system), 4)
    out["r2_added_by_system"], out["r2_added_by_model"] = round(full - r2(model), 4), round(full - r2(system), 4)
    c, controls = out["curtailable"], (out["placebo"], out["placebo_held_out"])
    out["pass"] = bool(c["interval_90"][0] > 0 and all(p["interval_90"][0] <= 0 <= p["interval_90"][1]
                                                       and c["interval_90"][0] > p["interval_90"][1] for p in controls)
                       and out["r2_added_by_system"] > out["r2_added_by_model"])
    return out


def run(h, plants, n=200):
    d = join(h, plants)
    return {"gate1": gate1(d), "gate2": gate2(d), "gate3": gate3(d), "gate4": gate4(d, n),
            "definitions": {"unrestricted": f"daylight, no registry entry, busbar price above {PRICE_FREE} USD/MWh"}}
