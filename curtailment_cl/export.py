"""Compact JSON for the web viewer: data/ -> web/public/data/. Run after `curtailment all`.

overview.json   headline figures, monthly series, gates and the thresholds they use     (first load)
plants.json     one row per plant, for the search box and the scores                    (first load)
siting.json     busbar metrics with the month x hour shape                              (siting view)
p/<plant_id>.json   months and hourly series of one plant                               (on demand)
b/<busbar>.json     hourly price of one busbar, shared by its plants                    (on demand)

The hourly 5-95 % limits are not written: they are the estimate plus two constants per plant, cut at 0 and at its peak.
"""
import json
import shutil
from collections import Counter

import numpy as np
import pandas as pd

from . import dataset
from .config import (
    FLEET_SHARE,
    GATE3_TOLERANCE,
    LIMITS,
    OUT,
    PRICE_FREE,
    PRICE_ZERO,
    REDUCED_DAYS,
    REDUCED_RATIO,
    ROOT,
)
from .gates import join
from .ingest.fetch import BUSBARS
from .instructions import cause

DEST = ROOT / "web" / "public" / "data"
SERIES = {"inj": "injected_mwh", "av": "available_mwh", "reg": "registry_mwh", "ord": "ordered_mw", "say": "stated_available_mw"}


def clean(v):
    """JSON value: NaN -> null, float32 noise removed, 5.0 -> 5."""
    if isinstance(v, dict):
        return {str(k): clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [clean(x) for x in v]
    if isinstance(v, (float, np.floating)):
        if not np.isfinite(v):
            return None
        v = round(float(v), 3)
        return int(v) if v == int(v) else v
    return v.item() if isinstance(v, np.generic) else v


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(clean(obj), ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")


def gap(x, k=1.0):
    """Available minus injected, MWh, with the hourly 5-95 % limits summed. Summing them assumes that all hourly errors
    share one sign, so the band is wider than a 90 % interval of the total. `k` corrects the model's own bias."""
    g = x.injected_mwh.sum()
    return {"gap": x.available_mwh.sum() * k - g, "low": x.available_low_mwh.sum() * k - g,
            "high": x.available_high_mwh.sum() * k - g}


def by_month(x, fn):
    return {m: fn(v) for m, v in x.groupby("month")}


def day_profile(d, k):
    """Mean day of each month for the comparable plants in the registry, MW: what they could deliver and what they delivered.
    Hours left out of the gaps (outages, partial availability) are left out here too."""
    x = d[d.comparable & d.in_registry & d.available_mwh.notna() & ~d.status.isin(["outage", "reduced"])]
    out = {}
    for m, v in x.groupby("month"):
        g = v.groupby("hour")[["available_mwh", "available_low_mwh", "available_high_mwh", "injected_mwh"]].sum()
        g = (g.reindex(range(1, 25)).fillna(0) / v.date.nunique()).round(0)
        low, high = g.available_low_mwh.sum() * k, g.available_high_mwh.sum() * k
        out[m] = {"available": (g.available_mwh * k).round(0).tolist(), "injected": g.injected_mwh.tolist(),
                  "low": low - g.injected_mwh.sum(), "high": high - g.injected_mwh.sum()}
    return out


def overview(d, plants, gates, findings, flows=None):
    comparable = d[d.comparable]
    r = comparable[comparable.status == "registry"]

    f = comparable[(comparable.status == "unrestricted") & comparable.in_registry]
    k = f.injected_mwh.sum() / f.available_mwh.sum()   # same correction as findings.registry_hours

    profile = day_profile(d, k)

    def same_hours(x, k=k):
        return {"registry": x.registry_mwh.sum(), **gap(x, k)}

    def interval(total):   # totals carry the interval of the total, months the wider sum of hourly limits
        low, high = total["interval_90_gwh"]
        return {"low": low * 1e3, "high": high * 1e3}

    zero = {}
    for name, sel in (("curtailable", comparable.in_registry), ("placebo", ~comparable.in_registry)):
        x = comparable[sel]
        z, f = x[x.status == "zero_price"], x[x.status == "unrestricted"]
        k = f.injected_mwh.sum() / f.available_mwh.sum()   # same correction as findings.unregistered
        zero[name] = {**gap(z, k), **interval(findings["unregistered_gap"][name]), "plants": x.plant_id.nunique(), "hours": len(z), "months": by_month(z, lambda v, k=k: gap(v, k))}
    return {"period": findings["period"], "months": sorted(d.month.unique()), "plants": len(plants), "day": profile,
            "injected": d.injected_mwh.sum(), "registry": d.registry_mwh.sum(),
            "same_hours": {**same_hours(r), **interval(findings["registry_hours"]), "plants": r.plant_id.nunique(), "months": by_month(r, same_hours)},
            "reference": findings["reference"], "orders": findings["orders"], "congestion": findings["congestion"], "zones": findings["zones"], "flows": flows, "zero_price": zero, "storage_plants": plants.storage_coupled.sum(), "understated_plants": plants.capacity_understated.sum(), "excluded_hours": findings["excluded_hours"],
            "gates": gates, "limits": {**LIMITS, "gate3": GATE3_TOLERANCE, "fleet_share": FLEET_SHARE,
                                       "price_free": PRICE_FREE, "price_zero": PRICE_ZERO, "reduced_days": REDUCED_DAYS,
                                       "reduced_ratio": REDUCED_RATIO}}


def plant_rows(d, plants, gates):
    registry = d[d.status == "registry"].groupby("plant_id").registry_mwh.sum()
    passed = set(gates["gate1"]["passed_plant_ids"])
    return [{"id": p.plant_id, "name": p.name, "region": p.region, "commune": p.commune, "owner": p.owner,
             "mw": p.net_capacity_mw, "peak": p.observed_capacity_mw, "band": [p.band_low_mwh, p.band_high_mwh], "mount": p.mount, "lat": round(p.lat, 5), "lon": round(p.lon, 5), "busbar": BUSBARS.get(p.busbar, p.busbar),
             "hours": p.unrestricted_hours, "rmse": p.rmse, "mae": p.mae, "bias": p.bias, "pass": p.plant_id in passed,
             "storage": p.storage_coupled, "understated": p.capacity_understated, "in_registry": p.in_registry, "registry": registry.get(p.plant_id, 0.0)}
            for p in plants.sort_values("name").itertuples(index=False)]


def plant_month(x):
    r, z = x[x.status == "registry"], x[x.status == "zero_price"]
    return {"injected": x.injected_mwh.sum(), "registry": r.registry_mwh.sum(), "registry_hours": len(r), "with": gap(r),
            "zero_hours": len(z), "without": gap(z), "excluded_hours": x.status.isin(["outage", "reduced"]).sum()}


def hourly(x, month):
    """One plant and month as columns indexed by (day - 1) * 24 + hour - 1; null where there is no row."""
    n = pd.Period(month).days_in_month * 24
    i = (x.date.str[8:].astype(int).values - 1) * 24 + x.hour.values - 1
    out = {"status": np.full(n, None, object)}
    out["status"][i] = [dataset.STATUS.index(s) for s in x.status]
    for key, col in SERIES.items():
        v = np.full(n, np.nan)
        v[i] = x[col].values
        if key == "av":      # an estimate that rounds to zero still has a band: 1 kWh keeps it apart from night
            v[i] = np.where((v[i] == 0) & (x.available_high_mwh.values > 0), 0.001, v[i])
        out[key] = v
    why = np.full(n, None, object)
    why[i] = cause(x.order_zone).map({"system": 0, "line": 1, "security": 2, "other": 3}).astype(object).where(x.order_zone.notna(), None)
    out["why"] = why
    return {k: v for k, v in out.items() if not pd.isna(v).all()}     # a column without values is left out


def prices(h, plants):
    """{busbar: {month: hourly prices}}, indexed like `hourly`."""
    bar = h.plant_id.map(plants.set_index("plant_id").busbar_code)
    p = h.assign(bar=bar)[["bar", "month", "date", "hour", "price_usd_mwh"]].dropna().drop_duplicates(["bar", "date", "hour"])
    out = {}
    for (b, m), x in p.groupby(["bar", "month"]):
        v = np.full(pd.Period(m).days_in_month * 24, np.nan)
        v[(x.date.str[8:].astype(int).values - 1) * 24 + x.hour.values - 1] = x.price_usd_mwh
        out.setdefault(b, {})[m] = v
    return out


def siting_rows(metrics, plants):
    used = plants.busbar.map(lambda b: BUSBARS.get(b, b)).value_counts()
    rows = []
    for b, m in metrics.items():
        months = sorted(m["free_by_month"])
        seasons = Counter(x[5:] for x in months)   # whole years only: every calendar month the same number of times
        row = {"id": b, "plants": used.get(b, 0), "days": m["days"], "from": months[0], "to": months[-1],
               "whole_years": len(seasons) == 12 and len(set(seasons.values())) == 1,
               "mean": m["mean_price"], "free": m["hours_per_year_below"]["1"], "cost": m["cost_running_cheapest_hours"],
               "cost_8h_yesterday": m.get("cost_8h_using_yesterday"), "stretch": m["median_free_stretch_h"],
               "days4": m["days_with_4_free_hours"]}
        year_of = {x[5:]: x for x in months}   # the profile covers twelve different calendar months
        row["heat"] = {year_of[k]: v for k, v in sorted(m["free_by_month_and_hour"].items(), key=lambda kv: year_of[kv[0]])}
        rows.append(row)
    return rows


def build(src=OUT, dest=DEST):
    lacking = [n for n in ("hourly", "plants.parquet", "gates.json", "findings.json", "siting.json") if not (src / n).exists()]
    if lacking:
        raise SystemExit(f"{src} lacks {lacking}. See 'Try it with the sample' in README.md")
    h, plants = dataset.read(src)
    gates, findings, metrics = (json.loads((src / f"{n}.json").read_text()) for n in ("gates", "findings", "siting"))
    d = join(h, plants)
    r = d[(d.status == "registry") & d.comparable].registry_mwh.sum() / 1e3
    if findings["period"] != [d.date.min(), d.date.max()] or abs(r - gates["gate3"]["registry_gwh"]) > 0.1:
        raise SystemExit("gates.json or findings.json do not match data/hourly: run `curtailment gates` and `curtailment findings`")
    h["month"], d["month"] = h.date.str[:7], d.date.str[:7]
    f = src / "flows.json"      # optional: tools/check_line_flows.py
    flows = json.loads(f.read_text()) if f.exists() else None
    shutil.rmtree(dest, ignore_errors=True)
    write(dest / "overview.json", overview(d, plants, gates, findings, flows))
    write(dest / "plants.json", plant_rows(d, plants, gates))
    write(dest / "siting.json", siting_rows(metrics, plants))
    series = dict(list(h.groupby("plant_id")))
    for i, x in d.groupby("plant_id"):
        write(dest / "p" / f"{i}.json", {"months": by_month(x, plant_month),
                                         "hours": {m: hourly(v, m) for m, v in series[i].groupby("month")}})
    for b, months in prices(h, plants).items():
        write(dest / "b" / f"{b}.json", months)
    files = [f for f in dest.rglob("*.json")]
    print(f"web data: {len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.1f} MB in {dest}")


if __name__ == "__main__":
    build()
