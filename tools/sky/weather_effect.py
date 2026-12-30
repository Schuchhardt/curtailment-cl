"""Questions 4 to 6: type of cloud at the same clearness, clouds that the satellite calls clear, and other weather under a clear sky. Also the hours of the gap for question 5."""
import glob
import json
import re
from pathlib import Path

import numpy as np
import pandas as pd

O, rng = "work/sky/w/", np.random.default_rng(0)
VARS = {"cloud_cover": ("all", 504), "cloud_cover_low": ("low", 504), "cloud_cover_mid": ("mid", 504), "cloud_cover_high": ("high", 504),
        "total_column_integrated_water_vapour": ("vapour", 504), "temperature_2m": ("temperature", 504), "aerosol_optical_depth": ("aod", 217)}
p = pd.read_parquet("work/rel/plants.parquet")
h = pd.read_parquet("work/sky/base.parquet")
h = h[(h.zenith < 80) & h.status.isin(["unrestricted", "zero_price"])].reset_index(drop=True)
h["date"] = h.date.astype(str)
row = pd.Series(range(len(p)), p.plant_id)[h.plant_id].values
end = (h.time_utc.astype("int64") // 3_600_000_000_000).values
for v, (name, n) in VARS.items():
    files = {int(re.search(r"-(\d+)\.npy", f)[1]): f for f in glob.glob(f"{O}{v}-*.npy")}
    lo, hi = min(files), max(files)
    x = np.full((len(p), (hi - lo + 1) * n), np.nan, "float32")
    for c, f in files.items():
        x[:, (c - lo) * n:(c - lo + 1) * n] = np.load(f)
    h[name] = (x[row, end - lo * n] + x[row, end - 1 - lo * n]) / 2       # mean of both ends of the hour
    print(name, "missing", round(float(h[name].isna().mean()), 4), h[name].quantile([.05, .5, .95]).round(2).tolist())
h["b"] = pd.cut(h.k, [-1, .3, .5, .7, .85, 2], labels=["<0.3", "0.3-0.5", "0.5-0.7", "0.7-0.85", ">0.85"])
h["el"] = pd.cut(90 - h.zenith, [-90, 20, 40, 90], labels=["low", "mid", "high"])
f, out = h[h.status == "unrestricted"], {}


def contrast(x, a, b, col="d", n=1000):
    """Mean of group a minus mean of group b, 90 % band with days resampled together."""
    days = np.unique(x.date)
    i, A = np.searchsorted(days, x.date), []
    for g in (a, b):
        A += [np.bincount(i[g], x[col].values[g], len(days)), np.bincount(i[g], minlength=len(days))]
    A = np.array(A).T
    j = rng.integers(0, len(days), (n, len(days)))
    s = A[j].sum(1)
    if min(a.sum(), b.sum()) < 100:
        return {"n": [int(a.sum()), int(b.sum())]}
    return {"difference": round(float(x[col].values[a].mean() - x[col].values[b].mean()), 2), "band": np.quantile(s[:, 0] / s[:, 1] - s[:, 2] / s[:, 3], [.05, .95]).round(2).tolist(),
            "n": [int(a.sum()), int(b.sum())], "days": [int(np.unique(i[a]).size), int(np.unique(i[b]).size)], "plants": [int(x.plant_id[a].nunique()), int(x.plant_id[b].nunique())]}


PARTS = {"test": False, "dev": True}
ZONES = ("country", "norte_grande", "norte_chico", "centro", "sur")
c = f[f.k <= .85].copy()
out["type"] = {}
for part, dev in PARTS.items():
    x = c[c.dev == dev].copy()
    x["d"] = x.y - x.groupby(["zone", "b", "el"], observed=True).y.transform("mean")
    hi, lo = (x.high >= 50) & (x.low < 20), (x.low >= 50) & (x.high < 20)
    for z in ZONES:
        s = np.ones(len(x), bool) if z == "country" else (x.zone == z).values
        y = x[s]
        r = contrast(y, hi.values[s], lo.values[s])
        r["high"], r["low"] = round(float(y.y[hi.values[s]].mean()), 2), round(float(y.y[lo.values[s]].mean()), 2)
        r["clearness"] = [round(float(y.k[hi.values[s]].mean()), 2), round(float(y.k[lo.values[s]].mean()), 2)]
        out["type"].setdefault(z, {})[part] = r
        print("type", z, part, r)

g = ["plant_id", "month", "hour"]
clear = f[f.k > .85].copy()
out["unseen"], out["weather"] = {}, {}
for part, dev in PARTS.items():
    x = clear[clear.dev == dev].copy()
    base = x[x["all"] < 20].groupby(g, observed=True).y.agg(["mean", "size"])
    m = x.join(base[base["size"] >= 2]["mean"], on=g, how="inner")
    m["d"] = m.y - m["mean"]
    for z in ZONES:
        y = m if z == "country" else m[m.zone == z]
        r = contrast(y, (y["all"] > 80).values, (y["all"] < 20).values)
        out["unseen"].setdefault(z, {})[part] = r
        print("unseen", z, part, r)
    size = x.groupby(g, observed=True).y.transform("size")
    x = x[size >= 6].copy()
    x["d"] = x.y - x.groupby(g, observed=True).y.transform("mean")
    for v in ("aod", "vapour", "temperature"):
        r_ = x.groupby(g, observed=True)[v].rank(pct=True)
        for z in ZONES:
            s = (x.zone == z).values if z != "country" else np.ones(len(x), bool)
            y = x[s]
            r = contrast(y, (r_[s] > 2 / 3).values, (r_[s] <= 1 / 3).values)
            r["medians"] = [round(float(y[v][(r_[s] > 2 / 3)].median()), 3), round(float(y[v][(r_[s] <= 1 / 3)].median()), 3)]
            out["weather"].setdefault(v, {}).setdefault(z, {})[part] = r
            print(v, z, part, r)

q = h[(h.status == "zero_price") & h.in_registry & h.comparable]
u = f[f.in_registry & f.comparable]
k = 0.9654
gap = (q.available_mwh * k - q.injected_mwh) / 1e3
t = gap.groupby([q.b, pd.cut(q["all"], [-1, 20, 50, 80, 101], labels=["<20", "20-50", "50-80", ">80"])], observed=True).sum().unstack().round(1)
print("gap by clearness and ERA5 cover\n", t.to_string())
out["gap_by_era5_cover"] = {str(a): b for a, b in t.T.to_dict().items()}
v = u[u.k > .85]
out["era5_cloudy_share_of_clear_hours"] = {"zero_price": round(float((q[q.k > .85]["all"] > 80).mean()), 3), "unrestricted": round(float((v["all"] > 80).mean()), 3)}
print(out["era5_cloudy_share_of_clear_hours"])
Path("work/sky/weather_effect.json").write_text(json.dumps(out, indent=1, default=float))
