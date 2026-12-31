"""Hourly GHI and DNI of NSRDB (GOES full disc, April to December 2025) at every cell of the satellite series. Same reader as tools/sky/nsrdb_ghi.py. No plant takes part. arg: ghi or dni."""
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import fsspec
import h5py
import numpy as np
import pandas as pd

sys.path.insert(0, "tools/history")
from nsrdb_index import U, index, rng

V = sys.argv[1]
O, u, t0 = f"work/aero/ns_{V}/", U % 2025, time.time()
os.makedirs(O, exist_ok=True)
p = pd.read_parquet("work/rel/plants.parquet")
cells = sorted({(round(round(a * 20) / 20, 2), round(round(b * 20) / 20, 2)) for a, b in zip(p.lat, p.lon)})
h = h5py.File(fsspec.filesystem("http").open(u, block_size=2**16, cache_type="blockcache"), "r")
if not os.path.exists("work/aero/coords.npy"):
    np.save("work/aero/coords.npy", h5py.File(fsspec.filesystem("http").open(u, block_size=2**24, cache_type="readahead"), "r")["coordinates"][:])
xy = np.load("work/aero/coords.npy")
near = np.flatnonzero((xy[:, 0] > -45) & (xy[:, 0] < -17) & (xy[:, 1] > -76) & (xy[:, 1] < -66))
site = {}
for a, b in cells:
    d = (xy[near, 0] - a) ** 2 + ((xy[near, 1] - b) * np.cos(np.radians(a))) ** 2
    site[a, b] = int(near[d.argmin()])
    assert d.min() ** .5 < .03, (a, b)
columns = {}
for j in site.values():
    columns.setdefault(j // 500, set()).add(j % 500)
print(len(cells), "cells", len(columns), "column blocks", round(time.time() - t0), "s", flush=True)
steps = range(12960 // 2000, 52560 // 2000 + 1)
with ThreadPoolExecutor(40) as ex:
    at = index(u, h, V, [(t * 2000, k * 500) for t in steps for k in columns], ex)
    print(len(at), "blocks", sum(n for _, n in at.values()) / 1e9, "GB", round(time.time() - t0), "s", flush=True)

    def get(job):
        (t, k), (a, n) = job
        f = f"{O}{t}_{k}.npy"
        if not os.path.exists(f):
            np.save(f + ".tmp.npy", np.frombuffer(rng(u, a, n), "<u2").reshape(2000, 500)[:, sorted(columns[k // 500])])
            os.replace(f + ".tmp.npy", f)
    for i, _ in enumerate(ex.map(get, at.items())):
        if i % 500 == 0:
            print(i, round(time.time() - t0), "s", flush=True)
time_utc = pd.date_range("2025-01-01", periods=52560, freq="10min")
out = []
for c, j in site.items():
    k, col = j // 500, sorted(columns[j // 500]).index(j % 500)
    v = np.concatenate([np.load(f"{O}{t * 2000}_{k * 500}.npy")[:, col] for t in steps])[:52560 - steps[0] * 2000]
    s = pd.Series(v.astype("float32"), time_utc[steps[0] * 2000:]).resample("1h").mean()
    s.index += pd.Timedelta(hours=1)      # labelled by the end of the hour, as the dataset
    out.append(pd.DataFrame({"lat": c[0], "lon": c[1], "time_utc": s.index, V: s.values}))
pd.concat(out).to_parquet(f"work/aero/nsrdb_{V}.parquet")
print("done", round(time.time() - t0), "s", flush=True)
