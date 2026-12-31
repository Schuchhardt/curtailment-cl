"""Hours of the study with their weather. Same definitions as tools/sky/base.py, on release v1.2: estimate, clearness, error of version 4 and split by blocks."""
import glob
import math
import re
import sys
import zlib

import numpy as np
import pandas as pd

sys.path.insert(0, ".")
from curtailment_cl.model.physics import clear_sky_ghi

p = pd.read_parquet("work/rel/plants.parquet")
block = [f"{math.floor(2 * a)}:{math.floor(2 * b)}" for a, b in zip(p.lat, p.lon)]
p["dev"] = [zlib.crc32(b.encode()) % 2 == 0 for b in block]
p["half"] = [zlib.crc32(b.encode()) // 2 % 2 == 0 for b in block]      # amendment of AEROSOL_PROTOCOL.md: the first rule put them all on one side
c = ["plant_id", "time_utc", "date", "hour", "status", "injected_mwh", "available_mwh", "ghi", "zenith"]
h = pd.read_parquet("work/rel/curtailment-cl-v1.2.parquet", columns=c, filters=[("status", "in", ["unrestricted", "zero_price"]), ("zenith", "<", 80.0)])
h = h[h.available_mwh.notna()].merge(p[["plant_id", "observed_capacity_mw", "mount", "zone", "in_registry", "comparable", "dev", "half"]], on="plant_id")
h["time_utc"] = h.time_utc.astype("datetime64[ns]")
h["date"] = h.date.astype(str)
assert h.date.max() < "2026-12-01"
at = p.set_index("plant_id")[["lat", "lon"]]
clear = pd.concat([pd.Series(clear_sky_ghi(x.time_utc, *at.loc[i]), x.index) for i, x in h.groupby("plant_id")])
h["k"] = (h.ghi / clear.clip(lower=10)).clip(0, 1.3).astype("float32")
h["y"] = ((h.available_mwh - h.injected_mwh) / h.observed_capacity_mw * 100).astype("float32")      # estimate minus output, % of capacity
h["a"] = (h.available_mwh / h.observed_capacity_mw * 100).astype("float32")

row = pd.Series(range(len(p)), p.plant_id)[h.plant_id].values
end = (h.time_utc.astype("int64") // 3_600_000_000_000).values
VARS = {"cloud_cover": ("cover", 504), "total_column_integrated_water_vapour": ("vapour", 504), "temperature_2m": ("temperature", 504),
        "precipitation": ("rain", 504), "aerosol_optical_depth": ("aod", 217)}


def week(x):
    """Sum and count of the 168 hours that end 24 hours before each hour, so that the day itself stays out."""
    ok = np.isfinite(x)
    s, n = (np.cumsum(np.pad(v, ((0, 0), (1, 0))), 1, dtype="float64") for v in (np.where(ok, x, 0), ok))
    i = np.arange(x.shape[1]) - 23
    lo, hi = np.clip(i - 168, 0, None), np.clip(i, 0, None)
    return s[:, hi] - s[:, lo], n[:, hi] - n[:, lo]


for v, (name, n) in VARS.items():
    files = {int(re.search(r"-(\d+)\.npy", f)[1]): f for f in glob.glob(f"work/aero/w/{v}-*.npy")}
    lo, hi = min(files), max(files)
    x = np.full((len(p), (hi - lo + 1) * n), np.nan, "float32")
    for c, f in files.items():
        x[:, (c - lo) * n:(c - lo + 1) * n] = np.load(f)
    e = end - lo * n
    if name != "rain":
        h[name] = (x[row, e] + x[row, e - 1]) / 2       # mean of both ends of the hour
    if name in ("rain", "aod"):
        s, m = week(x)
        w = np.where(m >= 120, s / np.maximum(m, 1) * (168 if name == "rain" else 1), np.nan)
        h[name + "_week"] = w[row, e].astype("float32")
    k = name if name in h else name + "_week"
    print(name, len(files), "of", hi - lo + 1, "files, missing", round(float(h[k].isna().mean()), 4))
for x in ("status", "zone", "mount"):
    h[x] = h[x].astype(str).astype("category")
h.to_parquet("work/aero/base.parquet")
clear = h[(h.k > .85) & (h.status == "unrestricted")]
print(len(h), len(clear), clear.plant_id.nunique(), h.date.min(), h.date.max(), h[["aod", "vapour", "rain_week"]].quantile([.05, .5, .95]).round(3).values.tolist())
