"""Siting engine for flexible loads: how often, when and for how long energy is close to free at each busbar."""
import glob
import gzip
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd

from .config import OUT, RAW

THRESHOLDS = (0, 1, 5, 10, 20, 40)  # USD/MWh
FREE = 1


def load(busbar):
    rows = []
    for f in sorted(glob.glob(str(RAW / "marginal_cost" / "*" / f"{busbar}.json.gz"))):
        rows += json.loads(gzip.decompress(Path(f).read_bytes()))
    d = pd.DataFrame(rows, columns=["date", "hour", "minute", "price"]).drop_duplicates(["date", "hour", "minute"])
    d = d.groupby(["date", "hour"], as_index=False).price.mean()
    d["hour"] += 1
    return d


def runs(mask):
    """Lengths of consecutive True stretches."""
    m = np.concatenate([[0], np.asarray(mask, int), [0]])
    step = np.diff(m)
    return np.flatnonzero(step == -1) - np.flatnonzero(step == 1)


def flexible_cost(d, hours_per_day):
    """Mean energy price paid by a load that runs the cheapest `hours_per_day` hours of every day (perfect foresight)."""
    return float(d.sort_values("price").groupby("date").price.head(hours_per_day).mean())


def metrics(d):
    """Profile over one whole year, so that seasons weigh the same at every busbar."""
    free = d.price <= FREE
    length = runs(free)
    month = d.date.str[5:7]
    cost = {k: round(flexible_cost(d, k), 2) for k in range(1, 25)}
    out = {"days": d.date.nunique(), "from": d.date.min(), "to": d.date.max(), "mean_price": round(float(d.price.mean()), 2),
           "hours_per_year_below": {str(t): round((d.price <= t).mean() * 8760) for t in THRESHOLDS},
           "free_by_hour": [round(float(v), 3) for v in free.groupby(d.hour).mean().reindex(range(1, 25)).fillna(0)],
           "free_by_month": free.groupby(d.date.str[:7]).mean().round(3).to_dict(),
           "free_by_month_and_hour": {m: [round(float(v), 2) for v in x.groupby("hour").free.mean().reindex(range(1, 25)).fillna(0)]
                                      for m, x in d.assign(free=free).groupby(month)},
           "mean_by_hour": [round(float(v), 1) for v in d.groupby("hour").price.mean().reindex(range(1, 25)).fillna(0)],
           "median_free_stretch_h": float(np.median(length)) if len(length) else 0.0,
           "days_with_4_free_hours": round(float((free.groupby(d.date).sum() >= 4).mean()), 3),
           "cost_running_cheapest_hours": {str(k): v for k, v in cost.items()}}
    # Can yesterday's shape be used to operate? Price today in the hours that were cheapest yesterday.
    p = d.pivot(index="date", columns="hour", values="price").dropna()
    order = np.argsort(p.values[:-1], axis=1)[:, :8]
    out["cost_8h_using_yesterday"] = round(float(np.take_along_axis(p.values[1:], order, 1).mean()), 2)
    return out


def last_year(days):
    """The last twelve complete calendar months of a list of dates."""
    counts = pd.Series(sorted(days)).str[:7].value_counts().sort_index()
    full = [m for m, n in counts.items() if n == pd.Period(m).days_in_month]
    return full[-12:]


def build(out=OUT):
    bars = sorted({os.path.basename(f)[:17] for f in glob.glob(str(RAW / "marginal_cost" / "*" / "*.json.gz"))})
    data = {b: load(b) for b in bars}
    window = last_year(set().union(*(set(d.date) for d in data.values())))
    result, left = {}, []
    for b, d in data.items():
        d = d[d.date.str[:7].isin(window)]
        if len(window) == 12 and d.date.nunique() == sum(pd.Period(m).days_in_month for m in window):
            result[b] = metrics(d)
        else:
            left.append(b)
    if not result:
        raise SystemExit("siting needs 12 complete months in data/raw/marginal_cost; siting.json was not changed")
    (out / "siting.json").write_text(json.dumps(result) + "\n")
    print(f"siting: {len(result)} busbars over {window[0]}..{window[-1]}; incomplete and left out: {left}")
    return result
