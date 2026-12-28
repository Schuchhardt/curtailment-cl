"""The four validation gates. Pure functions over the dataset, so that CI runs them on a frozen sample."""
import numpy as np
import pandas as pd
import statsmodels.api as sm

from .config import FLEET_SHARE, GATE3_TOLERANCE, LIMITS, PRICE_FREE, ZONES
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


def gate2(d):
    """Clear hours: do the physical and the empirical estimators agree? The empirical one is an upper envelope (95 % quantile) of real
    output, so it is compared with the same envelope of the physical estimate. `against_central_estimate` is the version 1 test."""
    x = d[(d.zenith < 80) & ~d.status.isin(["night", "outage", "reduced"])].copy()
    x["kc"] = x.ghi / clear_sky_ghi(x)
    x = x[x.kc.between(0.9, 1.15)]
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
    receive no curtailment orders: they are the placebo. A real effect shows in the curtailable plants only. The placebo has to
    hold twice: on all of them, and on the half (odd plant id) that took no part in learning the cloud curve."""
    x = d[d.comparable & d.status.isin(["zero_price", "unrestricted"]) & (d.available_mwh > 0.15 * d.cap)].copy()
    x["y"], x["month"] = (x.available_mwh - x.injected_mwh) / x.cap * 100, x.date.str[:7]
    slim = x[["plant_id", "date", "month", "hour", "status", "price_usd_mwh", "y"]].assign(
        sky=(x.ghi / clear_sky_ghi(x)).clip(0, 1.2).round(1))
    out = {}
    for name, sel in (("curtailable", x.in_registry), ("placebo", ~x.in_registry), ("placebo_held_out", ~x.in_registry & (x.plant_id % 2 == 1))):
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


def zone_gate1(x):
    """Gate 1 on the plants of one zone. The last evening is already next month in UTC: those few hours are not a month."""
    g = gate1(x)
    g["months"] = {m: s for m, s in g["months"].items() if m <= x.date.max()[:7]}
    return {**g, "pass": within(g["fleet"]) and all(within(s) for s in g["months"].values())}


def by_zone(d, n=200):
    """The same four gates, with the same limits, on the plants of each zone alone (docs/MODEL_V4_PROTOCOL.md, section 4). A gate that a
    zone has no plants to decide has not been passed: `undecided` says why. They do not change the result of the country."""
    out = {}
    for z in ZONES:
        x = d[d.zone == z]
        if x.empty:
            continue
        g, undecided = {"gate1": zone_gate1(x), "gate2": gate2(x)}, {}
        c = x[x.comparable]
        if (c.status == "registry").any():
            g["gate3"] = gate3(x)
        else:
            undecided["gate3"] = "no comparable plant with a registry entry"
        # A contrast needs hours of both prices in the plants of the registry, in the controls and in the half held out
        y = c[c.available_mwh > 0.15 * c.cap]
        groups = {"plants in the registry": y.in_registry, "control plants": ~y.in_registry,
                  "control plants held out": ~y.in_registry & (y.plant_id % 2 == 1)}
        lacking = [k for k, sel in groups.items() if not contrast_exists(y[sel])]
        if lacking:
            undecided["gate4"] = f"no contrast between zero and high prices: {', '.join(lacking)}"
        else:
            g["gate4"] = gate4(x, n)
            del g["gate4"]["placebo_by_zone"]
            for k in ("curtailable", "placebo", "placebo_held_out"):     # few plants: a finer cell may have no pair, and JSON has no NaN
                g["gate4"][k] = {m: None if isinstance(v, float) and np.isnan(v) else v for m, v in g["gate4"][k].items()}
        del g["gate1"]["passed_plant_ids"]
        passed = {k: k in g and g[k]["pass"] for k in ("gate1", "gate2", "gate3", "gate4")}
        out[z] = {**g, "undecided": undecided, "passed": passed, "pass": all(passed.values())}
    return out


def contrast_exists(x, high=30):
    """Is there any plant, month and hour of day with both a zero-price and a high-price hour? Same cells as matched_gap."""
    cell = ["plant_id", "hour"]
    a = x[x.status == "zero_price"]
    b = x[(x.status == "unrestricted") & (x.price_usd_mwh > high)]
    return not a[cell].assign(m=a.date.str[:7]).merge(b[cell].assign(m=b.date.str[:7]).drop_duplicates()).empty


def run(h, plants, n=200):
    d = join(h, plants)
    return {"gate1": gate1(d), "gate2": gate2(d), "gate3": gate3(d), "gate4": gate4(d, n), "zones": by_zone(d, n),
            "definitions": {"unrestricted": f"daylight, no registry entry, busbar price above {PRICE_FREE} USD/MWh"}}
