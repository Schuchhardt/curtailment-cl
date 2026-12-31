"""Questions 1, 2 and 4: error of version 4 on aerosol, water vapour and temperature within plant, month and hour. Question 5: the same slopes on the hours of the gap."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
h = pd.read_parquet("work/aero/base.parquet")
G = ["plant_id", "month", "hour"]
h[["available_mwh", "injected_mwh"]] = h[["available_mwh", "injected_mwh"]].astype("float64")
h["month"] = h.date.str[:7].astype("category")
h["aod10"], h["vapour10"], h["aod10_week"], h["rain10_week"] = h.aod * 10, h.vapour / 10, h.aod_week * 10, h.rain_week / 10
f = h[(h.k > .85) & (h.status == "unrestricted")].copy()
ZONES = ("country", "norte_grande", "norte_chico", "centro", "sur")
BASIC = ["aod10", "vapour10", "temperature"]


def slopes(x, cols, y="y", n=1000, draws=None):
    """Least squares on values minus the mean of their group; days resampled. Returns estimate, draws and counts."""
    x = x.dropna(subset=cols)
    g = x.groupby(G, observed=True)
    x = x[g[y].transform("size") >= 6]
    v = x[[*cols, y]].astype("float64")
    v = (v - v.groupby([x[c] for c in G], observed=True).transform("mean")).values
    days, i = np.unique(x.date, return_inverse=True)
    m = len(cols)
    S = np.array([[np.bincount(i, v[:, a] * v[:, b], len(days)) for b in range(m + 1)] for a in range(m)])      # m, m+1, days
    w = np.stack([np.ones(len(days)), *(np.bincount(d, minlength=len(days)) for d in rng.integers(0, len(days), (n, len(days))))]) if draws is None else draws(days)
    T = np.moveaxis(S @ w.T, 2, 0)
    b = np.linalg.solve(T[:, :, :m], T[:, :, m:])[..., 0]
    return b[0], b[1:], {"hours": len(x), "days": len(days), "plants": int(x.plant_id.nunique())}


def report(x, cols, **k):
    b, d, n = slopes(x, cols, **k)
    q = np.quantile(d, [.05, .95], axis=0)
    return {**{c: {"slope": round(b[j], 3), "band": q[:, j].round(3).tolist()} for j, c in enumerate(cols)}, **n}


def both(x, cols):
    r = {n: report(x[x.dev == d], cols) for n, d in (("test", False), ("dev", True))}
    for c in cols:
        s = [np.sign(r[n][c]["band"][0]) if np.prod(r[n][c]["band"]) > 0 else 0 for n in ("test", "dev")]
        r.setdefault("holds", {})[c] = bool(s[0] and s[0] == s[1])
    return r


def show(name, r):
    print(name, "|", " ; ".join(f"{c} {r['test'][c]['slope']} {r['test'][c]['band']} / {r['dev'][c]['slope']} {r['dev'][c]['band']} {'HOLDS' if ok else '-'}" for c, ok in r["holds"].items()), r["test"]["hours"], r["dev"]["hours"])


out = {"joint": {}, "alone": {}, "low_cover": {}, "week": {}, "mount": {}}
for z in ZONES:
    x = f if z == "country" else f[f.zone == z]
    out["joint"][z] = both(x, BASIC)
    out["low_cover"][z] = both(x[x.cover < 20], BASIC)
    out["week"][z] = both(x, [*BASIC, "aod10_week", "rain10_week"])
    for k in ("joint", "low_cover", "week"):
        show(f"{k} {z}", out[k][z])
for c in BASIC[:2]:
    out["alone"][c] = both(f, [c])
    show("alone", out["alone"][c])
for m in ("tracker", "fixed"):
    out["mount"][m] = both(f[f["mount"] == m], BASIC)
    show(m, out["mount"][m])
w = f[["aod10", "vapour10", "temperature"]].sub(f.groupby(G, observed=True)[["aod10", "vapour10", "temperature"]].transform("mean"))
out["within_group"] = {"sd": w.std().round(3).to_dict(), "correlation_aod_vapour": round(float(w.aod10.corr(w.vapour10)), 3), "spread_p10_p90": (w.quantile(.9) - w.quantile(.1)).round(3).to_dict()}
print(out["within_group"])

# question 5: slopes as a share of the estimate
for c in BASIC:
    for d in (f, h):
        d["r_" + c] = d.a * d[c]
R = ["r_" + c for c in BASIC]
b, draws, n = slopes(f, [*R, "a"])
q = np.quantile(draws, [.05, .95], axis=0)
out["share_of_estimate"] = {c: {"slope": round(b[j], 5), "band": q[:, j].round(5).tolist()} for j, c in enumerate(BASIC)}
print(out["share_of_estimate"])
out["gap"] = {}
e = pd.read_parquet("work/rel/curtailment-cl-v1.2.parquet", columns=["plant_id", "injected_mwh", "available_mwh"], filters=[("status", "==", "unrestricted")]).dropna().astype("float64")
e = e.groupby("plant_id").sum()      # the published ratio uses every hour, also with the sun lower than 10 degrees
for name, sel in (("registry", h.in_registry & h.comparable), ("control", ~h.in_registry & h.comparable)):
    x = h[sel]
    u, z = x[x.status == "unrestricted"], x[x.status == "zero_price"]
    k = e.loc[e.index.isin(x.plant_id)].sum()
    k = k.injected_mwh / k.available_mwh
    r = {"plants": int(x.plant_id.nunique()), "gap_gwh": round((z.available_mwh * k - z.injected_mwh).sum() / 1e3, 1)}
    z, u = z[z.k > .85], u[u.k > .85]
    r["clear_gap_gwh"], r["clear_available_gwh"] = round((z.available_mwh * k - z.injected_mwh).sum() / 1e3, 1), round(z.available_mwh.sum() * k / 1e3, 1)
    total = np.zeros(1001)
    for j, c in enumerate(BASIC[:2]):
        ok = u[u[c].notna()]
        s = (ok[c] * ok.available_mwh).groupby(ok.plant_id).sum() / ok.available_mwh.groupby(ok.plant_id).sum()
        E = ((z[c] - z.plant_id.map(s)) * z.available_mwh).sum() / 1e3
        g = draws[:, j] * E
        total += np.r_[b[j] * E, g]
        r[c] = {"explained_gwh": round(b[j] * E, 1), "band": np.quantile(g, [.05, .95]).round(1).tolist(),
                "mean_zero_price": round(float(np.average(z[c].fillna(z[c].mean()), weights=z.available_mwh)), 3), "mean_unrestricted": round(float(np.average(ok[c], weights=ok.available_mwh)), 3)}
    r["both"] = {"explained_gwh": round(total[0], 1), "band": np.quantile(total[1:], [.05, .95]).round(1).tolist()}
    out["gap"][name] = r
    print(name, r)
Path("work/aero/effect.json").write_text(json.dumps(out, indent=1, default=float))
