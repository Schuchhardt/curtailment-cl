"""Version 4 computed again with and without the cloud curve, each with its own calibration. args: part, parts. Same steps as tools/site/candidates.py."""
import sys
import time
import warnings

import numpy as np
import pandas as pd

sys.path.insert(0, ".")
from curtailment_cl.config import DAY_GHI, MIN_TRAIN_HOURS, PRICE_FREE
from curtailment_cl.model import physics as P

warnings.filterwarnings("ignore")
part, parts, t0 = int(sys.argv[1]), int(sys.argv[2]), time.time()
p = pd.read_parquet("work/rel/plants.parquet")
p["first"] = ~(p.in_registry & p.comparable)          # the plants of the gap go first
p = p.sort_values(["first", "plant_id"])[part::parts]
SKY = ["ghi", "dni", "dhi", "T2M", "WS10M"]
c = ["plant_id", "time_utc", "date", "status", "injected_mwh", "available_mwh", "registry_mwh", "price_usd_mwh", *SKY]
h = pd.read_parquet("work/rel/curtailment-cl-v1.0.parquet", columns=c, filters=[("plant_id", "in", p.plant_id.tolist())])
h["date"], h["status"] = h.date.astype(str), h.status.astype(str)
groups, res = dict(list(h.groupby("plant_id"))), []
del h
for n, q in enumerate(p.itertuples()):
    d = groups.pop(q.plant_id).set_index("time_utc").sort_index()
    raw = d.fillna({"T2M": 15, "WS10M": 3}).fillna({"ghi": 0, "dni": 0, "dhi": 0})
    working, known = d.groupby("date").injected_mwh.transform("sum") > 0, d[SKY].notna().all(axis=1)
    free = (known & (d.status != "reduced") & (d.ghi > DAY_GHI) & working & (d.registry_mwh.fillna(0) <= 0) & (d.price_usd_mwh > PRICE_FREE)).values
    month, g = d.date.str[:7].values, d.injected_mwh.values
    o = d[["plant_id"]].copy()
    for name, sky in (("curve", P.under_cloud(raw, q.lat, q.lon)), ("raw", raw)):
        U = P.candidates(sky, q.lat, q.lon)
        train, a, done = {k: u[free] for k, u in U.items()}, np.full(len(d), np.nan), {}
        for m in sorted(set(month)):
            te = month == m
            cap = d.injected_mwh[~te].quantile(.999)
            if not cap > 0 or (free & ~te).sum() < MIN_TRAIN_HOURS:
                continue
            if cap not in done:
                done = {cap: P.Calibration(train, g[free], month[free], cap)}
            design, k = done[cap].fit(m)
            a[te] = cap * P.output(U[design][te], k)
        o[name] = np.where(known, a, np.nan).astype("float32")
    res.append(o[(d.status != "night").values].reset_index())
    if n % 20 == 0:
        print(part, n, len(p), round(time.time() - t0), flush=True)
pd.concat(res).to_parquet(f"work/sky/curve_{part}.parquet")
print(part, "done", round(time.time() - t0), flush=True)
