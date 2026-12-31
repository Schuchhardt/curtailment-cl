"""Aerosol optical depth (CAMS, 0.4 degrees), water vapour, temperature, cloud cover and rain (ERA5, 0.25 degrees) at each plant, from the open Open-Meteo archive.
Nothing after 1 December 2026 is kept, so the month of the December test is not read."""
import os
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context

import fsspec
import numpy as np
import omfiles
import pandas as pd

O = "work/aero/w/"
os.makedirs(O, exist_ok=True)
p = pd.read_parquet("work/rel/plants.parquet")
VARS = [("copernicus_era5", v, .25, 504) for v in ("cloud_cover", "total_column_integrated_water_vapour", "temperature_2m", "precipitation")]
VARS.append(("cams_global", "aerosol_optical_depth", .4, 217))
first, last = pd.Timestamp("2025-03-01").timestamp() / 3600, pd.Timestamp("2026-12-01 04:00").timestamp() / 3600


def get(job):
    m, v, s, n, c = job
    o = f"{O}{v}-{c}.npy"
    if os.path.exists(o):
        return
    a, b = ((p.lat + 90) / s).round().astype(int).values, ((p.lon + 180) / s).round().astype(int).values
    fs = fsspec.filesystem("s3", anon=True, client_kwargs={"region_name": "us-west-2"})
    try:
        r = omfiles.OmFileReader.from_fsspec(fs, f"openmeteo/data/{m}/{v}/chunk_{c}.om")
    except FileNotFoundError:
        print("missing", v, c, flush=True)
        return
    x = np.asarray(r[a.min():a.max() + 1, b.min():b.max() + 1, :])[a - a.min(), b - b.min()].astype("float32")
    x[:, np.arange(c * n, c * n + x.shape[1]) > last] = np.nan
    np.save(o, x)


if __name__ == "__main__":
    jobs = [(m, v, s, n, c) for m, v, s, n in VARS for c in range(int(first // n), int(last // n) + 1)]
    with ProcessPoolExecutor(12, mp_context=get_context("spawn")) as ex:      # threads of one process block each other
        list(ex.map(get, jobs))
    print("done", len(jobs))
