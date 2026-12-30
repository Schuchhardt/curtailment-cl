"""Question 1: two satellite products at the same cells, April to December 2025. No plant output is used."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

BINS, LABELS = [-1, .3, .5, .7, .85, 2], ["<0.3", "0.3-0.5", "0.5-0.7", "0.7-0.85", ">0.85"]
p = pd.read_parquet("work/rel/plants.parquet")
p["clat"], p["clon"] = [round(round(a * 20) / 20, 2) for a in p.lat], [round(round(a * 20) / 20, 2) for a in p.lon]
one = p.drop_duplicates(["clat", "clon"])
b = pd.read_parquet("work/rel/curtailment-cl-v1.0.parquet", columns=["plant_id", "time_utc", "date", "ghi", "zenith"],
                    filters=[("plant_id", "in", one.plant_id.tolist()), ("zenith", "<", 80.0)])
b["time_utc"] = b.time_utc.astype("datetime64[ns]")
b = b[(b.time_utc < "2026-01-01") & b.ghi.notna()]
n = pd.read_parquet("work/sky/nsrdb.parquet").merge(one[["plant_id", "clat", "clon", "zone"]], left_on=["lat", "lon"], right_on=["clat", "clon"])
n["time_utc"] = n.time_utc.astype("datetime64[ns]")
b = b.merge(n[["plant_id", "time_utc", "nsrdb", "zone"]], on=["plant_id", "time_utc"])
import sys

sys.path.insert(0, ".")
from curtailment_cl.config import CLOUD_CLEARNESS, CLOUD_FACTOR
from curtailment_cl.model.physics import clear_sky_ghi

at = one.set_index("plant_id")[["lat", "lon"]]
b["cs"] = pd.concat([pd.Series(clear_sky_ghi(x.time_utc, *at.loc[i]), x.index) for i, x in b.groupby("plant_id")])
b = b[b.cs > 50]
b["ko"], b["kn"] = b.ghi / b.cs, b.nsrdb / b.cs
b["km"] = (b.ko + b.kn) / 2
b["corrected"] = b.ghi * np.interp(b.ko, CLOUD_CLEARNESS, CLOUD_FACTOR)
rng = np.random.default_rng(0)


def table(x, by):
    out = {}
    for g, v in x.groupby(pd.cut(x[by], BINS, labels=LABELS), observed=True):
        d = v.groupby("date")[["nsrdb", "ghi", "corrected"]].sum().values
        i = rng.integers(0, len(d), (1000, len(d)))
        s = d[i].sum(1)
        out[g] = {"hours": len(v), "nsrdb_over_openmeteo": round(v.nsrdb.sum() / v.ghi.sum(), 3), "band": np.quantile(s[:, 0] / s[:, 1], [.05, .95]).round(3).tolist(),
                  "curve_mean": round(v.corrected.sum() / v.ghi.sum(), 3)}
    return out


res = {"cells": int(b.plant_id.nunique()), "hours": len(b), "country": {k: table(b, k) for k in ("ko", "kn", "km")},
       "zones": {z: {k: table(x, k) for k in ("ko", "kn", "km")} for z, x in b.groupby("zone")},
       "correlation": round(b.ko.corr(b.kn), 3), "share_cloudy": {z: round(float((x.ko < .85).mean()), 3) for z, x in b.groupby("zone")},
       "lags": {k: round(float(b.ghi.corr(b.groupby("plant_id").nsrdb.shift(k))), 4) for k in (-1, 0, 1)}}
Path("work/sky/satellites.json").write_text(json.dumps(res, indent=1, default=float))
print(res["cells"], res["hours"], res["correlation"], res["share_cloudy"], res["lags"])
for k, t in res["country"].items():
    print(k, pd.DataFrame(t).T.to_string())
for z, t in res["zones"].items():
    print(z, {g: (v["hours"], v["nsrdb_over_openmeteo"], v["curve_mean"]) for g, v in t["km"].items()}, "| by ko", {g: v["nsrdb_over_openmeteo"] for g, v in t["ko"].items()})
