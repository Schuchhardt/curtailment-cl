"""Hours used by the study: daylight hours with an estimate, clearness, error of version 4 and the split by blocks."""
import math
import sys
import zlib

import numpy as np
import pandas as pd

sys.path.insert(0, ".")
from curtailment_cl.model.physics import clear_sky_ghi

p = pd.read_parquet("work/rel/plants.parquet")
p["dev"] = [zlib.crc32(f"{math.floor(2 * a)}:{math.floor(2 * b)}".encode()) % 2 == 0 for a, b in zip(p.lat, p.lon)]
c = ["plant_id", "time_utc", "date", "hour", "status", "injected_mwh", "available_mwh", "ghi", "zenith"]
h = pd.read_parquet("work/rel/curtailment-cl-v1.0.parquet", columns=c, filters=[("status", "in", ["unrestricted", "zero_price", "low_price", "registry"])])
h = h[h.available_mwh.notna()].merge(p[["plant_id", "observed_capacity_mw", "mount", "zone", "in_registry", "comparable", "dev"]], on="plant_id")
h["time_utc"] = h.time_utc.astype("datetime64[ns]")
at = p.set_index("plant_id")[["lat", "lon"]]
clear = pd.concat([pd.Series(clear_sky_ghi(x.time_utc, *at.loc[i]), x.index) for i, x in h.groupby("plant_id")])
h["clear_ghi"] = clear.astype("float32")
h["k"] = (h.ghi / clear.clip(lower=10)).clip(0, 1.3).astype("float32")
h["month"] = h.date.astype(str).str[:7].astype("category")
h["y"] = ((h.available_mwh - h.injected_mwh) / h.observed_capacity_mw * 100).astype("float32")      # estimate minus output, % of capacity
for x in ("status", "zone", "mount"):
    h[x] = h[x].astype(str).astype("category")
h.to_parquet("work/sky/base.parquet")
print(len(h), h.status.value_counts().to_dict(), np.round(h.k.quantile([.05, .5, .95]).values, 2))
