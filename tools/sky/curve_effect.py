"""Question 2: energy and gap with and without the cloud curve, each version calibrated on its own. And two checks added after seeing the results: the gap in hours that every source calls
clear, and the size of the gap next to the errors."""
import glob
import json
from pathlib import Path

import numpy as np
import pandas as pd

p = pd.read_parquet("work/rel/plants.parquet")
c = pd.concat([pd.read_parquet(f) for f in sorted(glob.glob("work/sky/curve_*.parquet"))])
c["time_utc"] = c.time_utc.astype("datetime64[ns]")
h = pd.read_parquet("work/sky/base.parquet").merge(c, on=["plant_id", "time_utc"], how="left")
h["b"] = pd.cut(h.k, [-1, .3, .5, .7, .85, 2], labels=["<0.3", "0.3-0.5", "0.5-0.7", "0.7-0.85", ">0.85"])
out = {"plants": int(c.plant_id.nunique()), "check_against_published": round(float(h.curve.sum() / h.available_mwh.sum()), 5),
       "mean_abs_difference_from_published_mwh": round(float((h.curve - h.available_mwh).abs().mean()), 5)}
f = h[h.status == "unrestricted"]
out["available_change_pct"] = {z: round(float((x.curve.sum() / x.raw.sum() - 1) * 100), 2) for z, x in [("country", h), *h.groupby("zone", observed=True)]}
out["available_change_pct_by_clearness"] = {b: round(float((x.curve.sum() / x.raw.sum() - 1) * 100), 2) for b, x in h.groupby("b", observed=True)}
out["error"] = {v: {b: {"bias": round(float(e.mean()), 2), "mae": round(float(e.abs().mean()), 2)} for b, x in [("all", f), *f.groupby("b", observed=True)]
                    for e in [(x[v] - x.injected_mwh) / x.observed_capacity_mw * 100]} for v in ("raw", "curve")}
for name, sel in (("registry", h.in_registry & h.comparable), ("control", ~h.in_registry & h.comparable)):
    x = h[sel]
    u, q, r = x[x.status == "unrestricted"], x[x.status == "zero_price"], {}
    for v in ("raw", "curve"):
        k = u.injected_mwh.sum() / u[v].sum()
        g = (q[v] * k - q.injected_mwh) / 1e3
        r[v] = {"ratio": round(float(k), 4), "gap_gwh": round(float(g.sum()), 1), "by_clearness": g.groupby(q.b, observed=True).sum().round(1).to_dict()}
        # added afterwards, not predicted: clear hours alone, against the ratio of clear unrestricted hours alone
        uc, qc = u[u.k > .85], q[q.k > .85]
        kc = uc.injected_mwh.sum() / uc[v].sum()
        days = np.unique(np.concatenate([uc.date.astype(str), qc.date.astype(str)]))
        D = np.zeros((len(days), 4))
        for j, (y, col) in enumerate(((uc, "injected_mwh"), (uc, v), (qc, v), (qc, "injected_mwh"))):
            D[:, j] = np.bincount(np.searchsorted(days, y.date.astype(str)), y[col].fillna(0), len(days))
        t = D[np.random.default_rng(0).integers(0, len(days), (1000, len(days)))].sum(1)
        r[v]["clear_hours_alone"] = {"ratio": round(float(kc), 4), "gap_gwh": round(float((qc[v] * kc - qc.injected_mwh).sum() / 1e3), 1),
                                     "band": np.quantile((t[:, 2] * t[:, 0] / t[:, 1] - t[:, 3]) / 1e3, [.05, .95]).round(1).tolist()}
    out[name] = r
# added afterwards, not predicted
x = h[h.in_registry & h.comparable]
u, q = x[x.status == "unrestricted"], x[x.status == "zero_price"].copy()
q["gap"] = (q.available_mwh * u.injected_mwh.sum() / u.available_mwh.sum() - q.injected_mwh) / 1e3
s = q[q.k > .85]
out["clear_gap_pct_of_available"] = round(float(s.gap.sum() * 1e3 / s.available_mwh.sum() * 100), 1)
out["clear_gap_pct_of_capacity"] = round(float(s.gap.sum() * 1e3 / s.observed_capacity_mw.sum() * 100), 1)
n = pd.read_parquet("work/sky/nsrdb.parquet")
n["time_utc"] = n.time_utc.astype("datetime64[ns]")
at = p.assign(lat=[round(round(a * 20) / 20, 2) for a in p.lat], lon=[round(round(a * 20) / 20, 2) for a in p.lon])[["plant_id", "lat", "lon"]]
m = q[q.time_utc < "2026-01-01"].merge(at, on="plant_id").merge(n, on=["lat", "lon", "time_utc"])
kn = m.nsrdb / m.clear_ghi.clip(lower=10)
out["april_december_2025"] = {"gap_gwh": round(float(m.gap.sum()), 1), "both_satellites_clear_gwh": round(float(m.gap[(m.k > .85) & (kn > .85)].sum()), 1)}
print(json.dumps(out, indent=1, default=float))
Path("work/sky/curve_effect.json").write_text(json.dumps(out, indent=1, default=float))
