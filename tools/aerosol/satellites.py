"""Question 3: GHI and DNI of Open-Meteo against NSRDB at the same cells under a clear sky, by aerosol and water vapour. April to December 2025. No plant output is used."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, ".")
from curtailment_cl.model.physics import clear_sky_ghi

rng = np.random.default_rng(0)
p = pd.read_parquet("work/rel/plants.parquet")
p["clat"], p["clon"] = [round(round(a * 20) / 20, 2) for a in p.lat], [round(round(a * 20) / 20, 2) for a in p.lon]
one = p.drop_duplicates(["clat", "clon"])
b = pd.read_parquet("work/rel/curtailment-cl-v1.2.parquet", columns=["plant_id", "time_utc", "date", "hour", "ghi", "dni", "zenith"],
                    filters=[("plant_id", "in", one.plant_id.tolist()), ("zenith", "<", 80.0), ("date", "<", "2026-01-01")])
b["time_utc"] = b.time_utc.astype("datetime64[ns]")
n = pd.read_parquet("work/aero/nsrdb_ghi.parquet").merge(pd.read_parquet("work/aero/nsrdb_dni.parquet"), on=["lat", "lon", "time_utc"], suffixes=("", ""))
n = n.rename(columns={"ghi": "n_ghi", "dni": "n_dni"}).merge(one[["plant_id", "clat", "clon", "zone"]], left_on=["lat", "lon"], right_on=["clat", "clon"])
n["time_utc"] = n.time_utc.astype("datetime64[ns]")
b = b[b.ghi.notna()].merge(n[["plant_id", "time_utc", "n_ghi", "n_dni", "zone"]], on=["plant_id", "time_utc"])
at = one.set_index("plant_id")[["lat", "lon"]]
b["cs"] = pd.concat([pd.Series(clear_sky_ghi(x.time_utc, *at.loc[i]), x.index) for i, x in b.groupby("plant_id")])
b = b[(b.cs > 50) & (b.ghi / b.cs > .85) & (b.n_ghi / b.cs > .85) & (b.dni > 0) & (b.n_dni > 0)]

row = pd.Series(range(len(p)), p.plant_id)[b.plant_id].values
end = (b.time_utc.astype("int64") // 3_600_000_000_000).values
for name, v, s, k in (("aod10", "aerosol_optical_depth", 217, 10), ("vapour10", "total_column_integrated_water_vapour", 504, .1)):
    lo, hi = end.min() // s, end.max() // s
    x = np.concatenate([np.load(f"work/aero/w/{v}-{c}.npy") for c in range(lo, hi + 1)], 1)
    b[name] = (x[row, end - lo * s] + x[row, end - 1 - lo * s]) / 2 * k
b = b.dropna()
b["month"] = b.date.astype(str).str[:7]
b["date"] = b.date.astype(str)
Y = {"ghi_ratio": np.log(b.ghi / b.n_ghi), "dni_ratio": np.log(b.dni / b.n_dni), "openmeteo_ghi": np.log(b.ghi / b.cs), "nsrdb_ghi": np.log(b.n_ghi / b.cs), "openmeteo_dni": np.log(b.dni), "nsrdb_dni": np.log(b.n_dni)}
b = b.assign(**{k: v * 100 for k, v in Y.items()})      # percent


def fit(x):
    X = ["aod10", "vapour10"]
    g = [x.plant_id, x.month, x.hour]
    x = x[x.groupby(g).ghi.transform("size") >= 6]
    v = x[[*X, *Y]].astype("float64")
    v = (v - v.groupby([x.plant_id, x.month, x.hour]).transform("mean")).values
    days, i = np.unique(x.date, return_inverse=True)
    S = np.array([[np.bincount(i, v[:, a] * v[:, c], len(days)) for c in range(v.shape[1])] for a in range(2)])
    w = np.stack([np.ones(len(days)), *(np.bincount(d, minlength=len(days)) for d in rng.integers(0, len(days), (1000, len(days))))])
    T = np.moveaxis(S @ w.T, 2, 0)
    s = np.linalg.solve(T[:, :, :2], T[:, :, 2:])
    q = np.quantile(s[1:], [.05, .95], axis=0).round(2)
    return {"hours": len(x), "days": len(days), "cells": int(x.plant_id.nunique()),
            **{k: {X[a]: {"slope": round(s[0, a, j], 2), "band": q[:, a, j].tolist()} for a in range(2)} for j, k in enumerate(Y)}}


out = {z: fit(b if z == "country" else b[b.zone == z]) for z in ("country", "norte_grande", "norte_chico", "centro", "sur")}
def level(x):
    """Total of Open-Meteo over total of NSRDB. Not a question of the protocol."""
    return {v: round(float(x[v].astype("float64").sum() / x["n_" + v].astype("float64").sum()), 3) for v in ("ghi", "dni")}


out["level"] = {"country": level(b), **{str(z): level(x) for z, x in b.groupby("zone")}, **{f"sun {e}": level(x) for e, x in b.groupby(pd.cut(90 - b.zenith, [0, 20, 40, 90]), observed=True)}}
Path("work/aero/satellites.json").write_text(json.dumps(out, indent=1, default=float))
print(out["level"])
for z, r in out.items():
    if "hours" in r:
        print(z, r["hours"], r["cells"], {k: [(r[k][c]["slope"], r[k][c]["band"]) for c in ("aod10", "vapour10")] for k in Y})
