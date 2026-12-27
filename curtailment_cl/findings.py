"""What the dataset says once the gates are known. Every figure carries its uncertainty and its caveat."""
import numpy as np
import pandas as pd

from .config import FLEET_SHARE, NORTH_OF, REDUCED_RATIO, ZONES
from .gates import draw_days, gate1, gate3, join, score, within
from .instructions import cause

UNREAD = ("ghi", "dni", "dhi", "T2M", "WS10M", "zenith", "envelope_mwh", "model_envelope_mwh")     # only the gates read these


def unregistered(d):
    """Gap (available - injected) with zero price and no registry entry, by group.
    Corrected by the same group's bias in unrestricted hours, so a model that reads high does not create energy."""
    out = {}
    d = d[d.comparable]
    for name, sel in (("curtailable", d.in_registry), ("placebo", ~d.in_registry)):
        x = d[sel]
        z, f = x[x.status == "zero_price"], x[x.status == "unrestricted"]
        z = z.assign(month=z.date.str[:7])
        k = f.injected_mwh.sum() / f.available_mwh.sum()
        gap = z.available_mwh * k - z.injected_mwh
        out[name] = {
            "plants": int(x.plant_id.nunique()), "hours": len(z), "available_gwh": round(z.available_mwh.sum() * k / 1e3, 1),
            "injected_gwh": round(z.injected_mwh.sum() / 1e3, 1), "gap_gwh": round(gap.sum() / 1e3, 1),
            "interval_90_gwh": gap_interval(x, "zero_price"), "matched": matched_energy(x),
            "stricter": {   # the same sum after removing what other causes could explain
                "without_hours_below_10pct_of_estimate_gwh": round(gap[z.injected_mwh > 0.1 * z.available_mwh].sum() / 1e3, 1),
                "only_plants_within_gate1_limits_gwh": round(gap[z.plant_id.isin(good(x))].sum() / 1e3, 1),
                "plants_within_gate1_limits": len(good(x)),
                "plants_with_positive_gap": int((gap.groupby(z.plant_id).sum() > 0).sum())},
            "registry_gwh_same_plants": round(x.registry_mwh.sum() / 1e3, 1),
            "ratio_in_unrestricted_hours": round(float(k), 4),
            "ratio_in_zero_price_hours": round(float(z.injected_mwh.sum() / z.available_mwh.sum()), 4),
            "gap_by_month_gwh": (gap.groupby(z.month).sum() / 1e3).round(1).to_dict()}
    return out


def good(x):
    f = x[x.status == "unrestricted"]
    e = (f.available_mwh - f.injected_mwh) / f.cap * 100
    return [i for i, v in e.groupby(f.plant_id) if within(score(v))]


def gap_interval(x, status, n=1000, seed=0):
    """90 % interval of the bias-corrected gap in one class of hours, resampling runs of seven days."""
    def daily(status):
        g = x[x.status == status].groupby("date")
        return pd.DataFrame({"a": g.available_mwh.sum(), "g": g.injected_mwh.sum()})
    days = sorted(x.date.unique())
    z, f = (daily(s).reindex(days).fillna(0).values for s in (status, "unrestricted"))
    rng = np.random.default_rng(seed)
    pick = np.stack([draw_days(rng, len(days), 7) for _ in range(n)])
    z, f = z[pick].sum(1), f[pick].sum(1)
    return [round(float(q) / 1e3, 1) for q in np.quantile(z[:, 0] * f[:, 1] / f[:, 0] - z[:, 1], [0.05, 0.95])]


def matched_energy(x):
    """The same gap measured only where a control exists: same plant, month and hour of day with price above 30 USD/MWh.
    Stricter and smaller, because in summer at midday high-price hours are rare."""
    x = x.assign(month=x.date.str[:7], e=x.available_mwh - x.injected_mwh)
    cell = ["plant_id", "month", "hour"]
    control = x[(x.status == "unrestricted") & (x.price_usd_mwh > 30)].groupby(cell).e.agg(["mean", "size"])
    z = x[x.status == "zero_price"].join(control[control["size"] >= 3]["mean"].rename("control"), on=cell)
    m = z[z.control.notna()]
    return {"gap_gwh": round((m.e - m.control).sum() / 1e3, 1), "share_of_hours_covered": round(len(m) / max(len(z), 1), 3),
            "share_of_energy_covered": round(m.available_mwh.sum() / max(z.available_mwh.sum(), 1), 3)}


def registry_hours(d):
    """Total gap in the hours where the registry has an entry, next to the registry itself."""
    x = d[d.comparable & d.in_registry]
    r, f = x[x.status == "registry"], x[x.status == "unrestricted"]
    k = f.injected_mwh.sum() / f.available_mwh.sum()
    return {"plants": int(r.plant_id.nunique()), "registry_gwh": round(r.registry_mwh.sum() / 1e3, 1),
            "physical_gap_gwh": round((r.available_mwh - r.injected_mwh).sum() / 1e3, 1),
            "physical_gap_bias_corrected_gwh": round((r.available_mwh.sum() * k - r.injected_mwh.sum()) / 1e3, 1),
            "interval_90_gwh": gap_interval(x, "registry")}


def by_hour(d):
    """Shape by hour of day in hours with a registry entry: official availability (injected + registry) over the physical one.
    The control is injected / physical in unrestricted hours, which carries the model's own hourly error."""
    x = d[d.comparable & d.in_registry]
    r, f = x[x.status == "registry"].groupby("hour"), x[x.status == "unrestricted"].groupby("hour")
    t = pd.DataFrame({"official_over_physical": (r.injected_mwh.sum() + r.registry_mwh.sum()) / r.available_mwh.sum(),
                      "control": f.injected_mwh.sum() / f.available_mwh.sum(), "registry_hours": r.size(),
                      "control_hours": f.size()}).dropna()
    t = t[(t.registry_hours >= 300) & (t.control_hours >= 300)]
    return t.round(3).reset_index().astype({"hour": int}).to_dict("records")


def reference(d):
    """The registry equals max(0, day-ahead availability - generation). Three checks of that day-ahead reference, from the
    most to the least dependent on this project's model. Covers only the days whose programme was downloaded."""
    x = d[d.forecast_mwh.notna() & d.comparable & d.in_registry]
    if x.empty:
        return None
    # 1. No model: a plant cannot generate more than what was available. Highest reference of the month against highest output
    x = x.assign(month=x.date.str[:7])
    peak = x[x.cap >= 20].groupby(["month", "plant_id", "name"]).agg(
        days=("date", "nunique"), reference=("forecast_mwh", "max"), output=("injected_mwh", "max")).reset_index()
    peak = peak[peak.days >= 20]
    above = peak[peak.output > 1.05 * peak.reference]
    # 2. No model: reference against output in unrestricted hours
    f = x[x.status == "unrestricted"]
    e, a = (f.forecast_mwh - f.injected_mwh) / f.cap * 100, (f.available_mwh - f.injected_mwh) / f.cap * 100
    g = pd.DataFrame({"hour": f.hour, "f": e, "a": a}).groupby("hour")
    t = pd.DataFrame({"reference_bias": g.f.mean(), "physical_bias": g.a.mean(), "reference_mae": g.f.apply(lambda v: v.abs().mean()),
                      "physical_mae": g.a.apply(lambda v: v.abs().mean()), "hours": g.size()})
    midday = f.hour.between(11, 16)
    # 3. With the model: reference against the physical estimate, by class of hour
    cls = {}
    for s in ("unrestricted", "registry", "zero_price"):
        y = x[x.status == s]
        if len(y):
            cls[s] = {"hours": len(y), "reference_gwh": y.forecast_mwh.sum() / 1e3, "injected_gwh": y.injected_mwh.sum() / 1e3,
                      "physical_gwh": y.available_mwh.sum() / 1e3, "registry_gwh": y.registry_mwh.sum() / 1e3,
                      "share_of_hours_reference_below_output": float((y.forecast_mwh < y.injected_mwh).mean())}
    return {"days": sorted(x.date.unique()), "plants": int(x.plant_id.nunique()),
            "peak_check": {"plant_months": len(peak), "output_above_reference_by_5pct": len(above),
                           "plants": above.drop(columns="days").round(1).to_dict("records")},
            "unrestricted": {**_errors(e, a), "midday": _errors(e[midday], a[midday]),
                             "by_hour": t[t.hours >= 50].round(2).reset_index().astype({"hour": int}).to_dict("records")},
            "by_class": {k: {m: (round(v, 3) if isinstance(v, float) else v) for m, v in c.items()} for k, c in cls.items()}}


def _errors(reference, physical):
    if len(reference) < 50:
        return {"hours": len(reference)}
    return {"hours": len(reference), "reference_bias": round(float(reference.mean()), 2),
            "reference_mae": round(float(reference.abs().mean()), 2), "physical_bias": round(float(physical.mean()), 2),
            "physical_mae": round(float(physical.abs().mean()), 2)}


def orders(d):
    """Zero-price hours without a registry entry, against the dispatch instructions in force. The estimate never used them.
    A limiting order is one below the available power that the same order states."""
    d = d[d.in_registry & d.comparable]
    if "ordered_mw" not in d or not d.ordered_mw.notna().any():
        return None
    x = d[(d.status == "unrestricted") & d.available_mwh.notna()]
    k = x.injected_mwh.sum() / x.available_mwh.sum()
    d = d.assign(gap=d.available_mwh * k - d.injected_mwh, limited=d.limited_share > 0.5, known=d.ordered_mw.notna())
    z = d[(d.status == "zero_price") & d.available_mwh.notna()]
    s, tol = z[z.limited], 0.1 * z.cap
    daily = lambda v: v.groupby("date").gap.sum().reindex(sorted(z.date.unique())).fillna(0).values
    a, b = daily(s), daily(z)
    rng = np.random.default_rng(0)
    pick = np.stack([draw_days(rng, len(a), 7) for _ in range(1000)])
    total = z.gap.sum()
    ref = s[s.forecast_mwh.notna()]
    r = d[(d.status == "registry") & d.limited & d.available_mwh.notna()]
    f = r.groupby(["date", "hour"])[["available_mwh", "stated_available_mw", "cap"]].sum()
    f = f[f.cap > FLEET_SHARE * d.groupby("plant_id").cap.first().sum()]
    free = d[(d.status == "unrestricted") & d.known & ~d.limited & (d.available_mwh > 0.1 * d.cap)]
    return {
        "days_with_orders": int(d[d.known].date.nunique()), "plants_with_orders": int(d[d.known].plant_id.nunique()),
        "zero_price_without_registry": {
            "gap_gwh": round(total / 1e3, 1),
            "gap_under_limiting_order_gwh": round(s.gap.sum() / 1e3, 1),
            "share_of_gap_under_limiting_order": round(float(s.gap.sum() / total), 3),
            "share_interval_90": [round(float(q), 3) for q in np.quantile(a[pick].sum(1) / b[pick].sum(1), [0.05, 0.95])],
            "share_of_hours_under_limiting_order": round(float(z.limited.mean()), 3),
            "hours_under_limiting_order": len(s),
            "injected_within_10pct_of_capacity_of_order": round(float(((s.injected_mwh - s.ordered_mw).abs() < tol[s.index]).mean()), 3),
            "ordered_gwh": round(s.ordered_mw.sum() / 1e3, 1), "injected_gwh": round(s.injected_mwh.sum() / 1e3, 1),
            "stated_available_gwh": round(s.stated_available_mw.sum() / 1e3, 1), "physical_gwh": round(s.available_mwh.sum() * k / 1e3, 1),
            "hours_with_day_ahead_sample": len(ref),
            "share_where_day_ahead_was_not_above_output": round(float((ref.forecast_mwh <= ref.injected_mwh + 0.5).mean()), 3) if len(ref) else None},
        "registry_hours_under_limiting_order": {
            "hours": len(r), "physical_over_stated_available": round(float(r.available_mwh.sum() / r.stated_available_mw.sum()), 3),
            "fleet": score((f.available_mwh - f.stated_available_mw) / f.cap * 100)},
        "stated_available_minus_output_in_unrestricted_hours_pct": round(float(((free.stated_available_mw - free.injected_mwh) / free.cap).mean() * 100), 1)
        if len(free) else None}


def congestion(d, n=1000):
    """The gap under a limiting order, by the reason the Coordinador states with it: surplus in the whole system, or a line or
    substation at its limit. The price south of the line checks that reason with another source: if a line is full, power is worth
    something on the other side; if the whole system has a surplus, it is worth nothing there either."""
    d = d[d.in_registry & d.comparable & d.available_mwh.notna()]
    if "order_zone" not in d or not d.order_zone.notna().any():
        return None
    f = d[d.status == "unrestricted"]
    d = d.assign(gap=d.available_mwh * f.injected_mwh.sum() / f.available_mwh.sum() - d.injected_mwh, cause=cause(d.order_zone))
    out, rng = {}, np.random.default_rng(0)
    for status in ("zero_price", "registry"):
        z = d[(d.status == status) & (d.limited_share > 0.5)]
        t = z.pivot_table(index="date", columns="cause", values="gap", aggfunc="sum").reindex(sorted(d.date.unique())).fillna(0)
        t = t.reindex(columns=["system", "line"], fill_value=0)
        s = t.values[np.stack([draw_days(rng, len(t), 7) for _ in range(n)])].sum(1)
        share = np.quantile(s[:, 1] / s.sum(1), [0.05, 0.95])
        causes = {}
        for c, x in z.groupby("cause"):
            p = x[x.lat > NORTH_OF].drop_duplicates(["date", "hour"]).south_price_usd_mwh.dropna()   # one price for each hour, not for each plant
            causes[c] = {"plant_hours": len(x), "gap_gwh": round(x.gap.sum() / 1e3, 1), "registry_gwh": round(x.registry_mwh.sum() / 1e3, 1),
                         "south_price_mean": round(float(p.mean()), 1) if len(p) else None,
                         "south_above_10_usd_share": round(float((p > 10).mean()), 3) if len(p) else None}
        line = z[z.cause == "line"].groupby("order_zone").gap.sum().sort_values(ascending=False) / 1e3
        out[status] = {"causes": causes, "line_share": round(float(t.line.sum() / t.values.sum()), 3),
                       "line_share_interval_90": [round(float(q), 3) for q in share], "lines_gwh": line.head(6).round(1).to_dict(),
                       "months_gwh": {c: (t[c].groupby(t.index.str[:7]).sum() / 1e3).round(2).to_dict() for c in t}}
    return out


def zones(d):
    """The same figures by zone. Errors of opposite sign in two zones can cancel out in the total, so each one shows its own.
    Gate 1 is the one that needs no registry; gate 3 only where the zone has plants in it."""
    out = {}
    for z in ZONES:
        x = d[d.zone == z]
        if x.empty:
            continue
        g, first = gate1(x), x.drop_duplicates("plant_id")
        g["months"] = {m: s for m, s in g["months"].items() if m <= x.date.max()[:7]}   # the last evening is already next month in UTC
        listed = x[x.comparable & x.in_registry]
        out[z] = {"plants": len(first), "capacity_mw": round(first.cap.sum(), 1), "injected_gwh": round(x.injected_mwh.sum() / 1e3, 1),
                  "registry_gwh_all": round(x.registry_mwh.sum() / 1e3, 1), "listed_plants": int(first.in_registry.sum()),
                  "error": g["fleet"], "months_outside": [m for m, s in g["months"].items() if not within(s)], "months": len(g["months"]),
                  "gate1": g["pass"], "median_plant_mae": g["median_plant_mae"], "plants_passed": g["plants_passed"],
                  "gap": {k: {"plants": v["plants"], "gap_gwh": v["gap_gwh"], "interval_90_gwh": v["interval_90_gwh"]}
                          for k, v in unregistered(x).items() if v["hours"]}}
        if (listed.status == "registry").any():
            t = gate3(x)
            out[z]["registry_hours"] = {**registry_hours(x), "ratio": t["ratio"], "gate3": t["pass"]}
    return out


def by_plant(d):
    out = []
    for (i, n), x in d.groupby(["plant_id", "name"]):
        r, z = x[x.status == "registry"], x[x.status == "zero_price"]
        out.append({"plant_id": int(i), "name": n, "injected_gwh": x.injected_mwh.sum() / 1e3, "registry_gwh": r.registry_mwh.sum() / 1e3,
                    "physical_gap_registry_gwh": (r.available_mwh - r.injected_mwh).sum() / 1e3,
                    "low_gwh": (r.available_low_mwh - r.injected_mwh).sum() / 1e3,
                    "high_gwh": (r.available_high_mwh - r.injected_mwh).sum() / 1e3,
                    "unregistered_gap_gwh": (z.available_mwh - z.injected_mwh).sum() / 1e3 if len(z) else 0.0})
    return [{k: (round(float(v), 2) if isinstance(v, (float, np.floating)) else v) for k, v in o.items()} for o in out]


def run(h, plants):
    d = join(h, plants, drop=UNREAD)
    return {"period": [d.date.min(), d.date.max()], "plants": int(d.plant_id.nunique()),
            "injected_gwh": round(d.injected_mwh.sum() / 1e3, 1), "registry_gwh": round(h.registry_mwh.astype(float).sum() / 1e3, 1),
            "registry_on_days_without_output_gwh": round(d[d.status == "outage"].registry_mwh.sum() / 1e3, 1),
            "without_irradiance": {"hours": int((h.status == "no_irradiance").sum()),
                                   "injected_gwh": round(h[h.status == "no_irradiance"].injected_mwh.astype(float).sum() / 1e3, 1),
                                   "registry_gwh": round(h[h.status == "no_irradiance"].registry_mwh.astype(float).sum() / 1e3, 1)},
            "registry_hours": registry_hours(d),
            "unregistered_gap": unregistered(d), "by_hour": by_hour(d), "reference": reference(d), "orders": orders(d), "congestion": congestion(d),
            "zones": zones(d), "by_plant": by_plant(d), "excluded_hours": d.status.isin(["outage", "reduced"]).groupby(d.status).size().loc[
                lambda s: s.index.isin(["outage", "reduced"])].to_dict(),
            "reading": "The unregistered gap is a measurement gap, not a statement about intent. "
                       f"Days without output and partial outages (15-day peak below {REDUCED_RATIO:.0%} of the estimate) are excluded."}
