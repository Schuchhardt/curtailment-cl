"""Question 6: would a correction for aerosol and water vapour pay? Development blocks without control plants of odd id; learned on one half of the blocks and applied to the other."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, ".")
from curtailment_cl.config import FLEET_SHARE

h = pd.read_parquet("work/aero/base.parquet")
h = h[(h.status == "unrestricted") & h.dev & (h.in_registry | (h.plant_id % 2 == 0))].reset_index(drop=True)
h["month"] = h.date.str[:7]
h["aod10"], h["vapour10"] = h.aod * 10, h.vapour / 10
clear = (h.k > .85).values
G = ["plant_id", "month", "hour"]


def learn(x):
    """Slopes as a share of the estimate, within plant, month and hour; temperature is held but not corrected."""
    X = ["aod10", "vapour10", "temperature"]
    x = x.dropna(subset=X)
    x = x[x.groupby(G).y.transform("size") >= 6]
    v = pd.DataFrame({**{c: x.a * x[c] for c in X}, "a": x.a, "y": x.y}).astype("float64")
    v = (v - v.groupby([x[c] for c in G]).transform("mean")).values
    return dict(zip(X, np.linalg.lstsq(v[:, :4], v[:, 4], rcond=None)[0]))


def scores(e):
    """e: estimate minus output, MW. Fleet: hourly sums over hourly capacity. Average plant: mean of the plants."""
    d = pd.DataFrame({"t": h.time_utc, "p": h.plant_id, "e": e, "c": h.observed_capacity_mw, "m": h.hour.between(11, 16)})
    fleet = d.groupby("t").agg(e=("e", "sum"), c=("c", "sum"), m=("m", "first"))
    fleet = fleet[fleet.c >= FLEET_SHARE * h.drop_duplicates("plant_id").observed_capacity_mw.sum()]      # as gate 1
    y, d["y"] = fleet.e / fleet.c * 100, d.e / d.c * 100
    d["abs"] = d.y.abs()
    g, mid = d.groupby("p"), d[d.m].groupby("p").y.mean()
    return {"fleet_mae": y.abs().mean(), "fleet_bias": abs(y.mean()), "fleet_midday": abs(y[fleet.m].mean()),
            "plant_mae": g["abs"].mean().mean(), "plant_bias": g.y.mean().abs().mean(), "plant_midday": mid.abs().mean()}


base = scores(h.available_mwh - h.injected_mwh)
out = {"plants": int(h.plant_id.nunique()), "hours": len(h), "clear_hours": int(clear.sum()), "version_4": base, "slopes": {}}
S = {half: learn(h[clear & (h.half == half)]) for half in (True, False)}
out["slopes"] = {str(k): v for k, v in S.items()}
for name, use in (("both", ["aod10", "vapour10"]), ("aerosol", ["aod10"]), ("vapour", ["vapour10"])):
    cut = np.zeros(len(h))
    for half in (True, False):
        s = (h.half == half).values & clear
        for c in use:
            x = h[c].where(s)
            cut[s] += (S[not half][c] * (x - x.groupby(h.plant_id).transform("mean")))[s].fillna(0)
    a = h.available_mwh * (1 - cut)
    a *= h.available_mwh.groupby(h.plant_id).transform("sum") / a.groupby(h.plant_id).transform("sum")
    r = scores(a - h.injected_mwh)
    gain = {k: base[k] - r[k] for k in r}
    out[name] = {"scores": r, "improvement": gain,
                 "pays": bool(gain["plant_mae"] >= .10 and gain["fleet_mae"] >= 0 and min(gain[k] for k in gain if "bias" in k or "midday" in k) >= -.01)}
Path("work/aero/candidate.json").write_text(json.dumps(out, indent=1, default=float))
print(out["plants"], out["hours"], out["slopes"])
print(pd.DataFrame({"version_4": base, **{k: out[k]["scores"] for k in ("both", "aerosol", "vapour")}}).round(3).to_string())
print({k: out[k]["pays"] for k in ("both", "aerosol", "vapour")})
