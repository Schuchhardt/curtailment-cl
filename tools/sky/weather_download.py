"""Clouds by height, water vapour, temperature (ERA5, 0.25 degrees) and aerosol optical depth (CAMS, 0.4 degrees) at each plant, from the open Open-Meteo archive.
args: part, parts. Hours are UTC; ERA5 and CAMS clouds are instant values, joined later to the hour that ends then."""
import os
import sys

import fsspec
import numpy as np
import omfiles
import pandas as pd

O, part, parts = "work/sky/w/", int(sys.argv[1]), int(sys.argv[2])
p = pd.read_parquet("work/rel/plants.parquet")
fs = fsspec.filesystem("s3", anon=True, client_kwargs={"region_name": "us-west-2"})
VARS = [("copernicus_era5", v, .25, 504) for v in ("cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "total_column_integrated_water_vapour", "temperature_2m")]
VARS.append(("cams_global", "aerosol_optical_depth", .4, 217))
first, last = pd.Timestamp("2025-04-01").timestamp() / 3600, pd.Timestamp("2026-12-02").timestamp() / 3600
jobs = [(m, v, s, n, c) for m, v, s, n in VARS for c in range(int(first // n), int(last // n) + 1)]
for m, v, s, n, c in jobs[part::parts]:
    o = f"{O}{v}-{c}.npy"
    if os.path.exists(o):
        continue
    a, b = ((p.lat + 90) / s).round().astype(int).values, ((p.lon + 180) / s).round().astype(int).values
    try:
        r = omfiles.OmFileReader.from_fsspec(fs, f"openmeteo/data/{m}/{v}/chunk_{c}.om")
    except FileNotFoundError:
        print("missing", v, c, flush=True)
        continue
    x = np.asarray(r[a.min():a.max() + 1, b.min():b.max() + 1, :])
    np.save(o, x[a - a.min(), b - b.min()].astype("float32"))
print(part, "done", flush=True)
