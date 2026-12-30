"""Question 3: error left by zone and clearness. Question 7a and 7b: the same error applied to the hours of the gap."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

BINS, L = [-1, .3, .5, .7, .85, 2], ["<0.3", "0.3-0.5", "0.5-0.7", "0.7-0.85", ">0.85"]
rng = np.random.default_rng(0)
h = pd.read_parquet("work/sky/base.parquet")
h["b"] = pd.cut(h.k, BINS, labels=L)
h["date"] = h.date.astype(str)
f = h[(h.status == "unrestricted") & (h.zenith < 80)]


def band(x, n=1000):
    a = x.groupby("date").y.agg(["sum", "size"]).values
    i = rng.integers(0, len(a), (n, len(a)))
    return np.quantile(a[i, 0].sum(1) / a[i, 1].sum(1), [.05, .95]).round(2).tolist()


out = {"error": {}, "hours": len(f), "plants": int(f.plant_id.nunique())}
for z in ("country", "norte_grande", "norte_chico", "centro", "sur"):
    x = f if z == "country" else f[f.zone == z]
    t = {}
    for g, v in x.groupby("b", observed=True):
        r = {n: {"bias": round(float(w.y.mean()), 2), "band": band(w), "mae": round(float(w.y.abs().mean()), 2), "hours": len(w), "days": int(w.date.nunique())}
             for n, w in (("test", v[~v.dev]), ("dev", v[v.dev])) if w.date.nunique() > 3}
        s = [np.sign(r[n]["band"][0]) if n in r and np.prod(r[n]["band"]) > 0 else 0 for n in ("test", "dev")]
        t[g] = {**r, "left": bool(s[0] != 0 and s[0] == s[1]), "share_hours": round(len(v) / len(x), 3), "share_abs_error": round(float(v.y.abs().sum() / x.y.abs().sum()), 3)}
        print(z, g, t[g])
    out["error"][z] = t

# the gap, as findings.py counts it: estimate times the ratio of unrestricted hours, minus output
h["el"] = pd.cut(90 - h.zenith, [-90, 20, 40, 90], labels=["low", "mid", "high"])
out["gap"] = {}
for name, sel in (("registry", h.in_registry & h.comparable), ("control", ~h.in_registry & h.comparable)):
    x = h[sel]
    u, q = x[x.status == "unrestricted"], x[x.status == "zero_price"]
    k = u.injected_mwh.sum() / u.available_mwh.sum()
    gap = (q.available_mwh * k - q.injected_mwh) / 1e3
    s = pd.DataFrame({"gap": gap.groupby(q.b, observed=True).sum(), "available": (q.available_mwh * k).groupby(q.b, observed=True).sum() / 1e3, "hours": q.groupby("b", observed=True).size()})
    r = {"gap_gwh": round(gap.sum(), 1), "by_clearness": s.round(1).T.to_dict(), "clear_share": round(s.gap.iloc[-1] / s.gap.sum(), 3)}
    for src, w in (("same_group", u), ("all_plants", h[h.status == "unrestricted"])):
        days, code = np.unique(w.date), None
        w = w.assign(day=np.searchsorted(days, w.date))
        cells = ["zone", "el", "b"]
        full = pd.MultiIndex.from_product([sorted(h.zone.unique()), ["low", "mid", "high"], L])
        a = w.groupby([*cells, "day"], observed=True)[["injected_mwh", "available_mwh"]].sum()
        n = w.groupby(cells, observed=True).size().reindex(full).fillna(0).values
        T = np.zeros((len(full), len(days), 2))
        T[full.get_indexer(a.index.droplevel(3)), a.index.get_level_values(3)] = a.values
        A = q.groupby(cells, observed=True).available_mwh.sum().reindex(full).fillna(0).values / 1e3

        def explained(m, T=T, n=n, A=A):
            t = np.tensordot(T, m, (1, 0)).reshape(4, 3, 5, 2)
            country = t.sum(0, keepdims=True)
            c = np.where((n.reshape(4, 3, 5) >= 50)[..., None], t, country)
            rc = c[..., 0] / np.maximum(c[..., 1], 1e-9)
            c0 = np.where((n.reshape(4, 3, 5).sum(2) >= 50)[..., None], t.sum(2), country.sum(2))
            r0 = c0[..., 0] / c0[..., 1]
            clear = rc[..., 4]
            B = A.reshape(4, 3, 5)
            return [(B * (r0[..., None] - rc)).sum(), (B * (clear[..., None] - rc))[..., :4].sum()]
        mid = explained(np.ones(len(days)))
        bt = np.array([explained(np.bincount(rng.integers(0, len(days), len(days)), minlength=len(days)).astype(float)) for _ in range(1000)])
        qs = np.quantile(bt, [.05, .95], axis=0).round(1)
        r[src] = {"explained_gwh": round(mid[0], 1), "band": qs[:, 0].tolist(), "excess_of_cloudy_hours_against_clear_gwh": round(mid[1], 1), "band_excess": qs[:, 1].tolist()}
    out["gap"][name] = r
    print(name, json.dumps(r, default=float))
Path("work/sky/after_curve.json").write_text(json.dumps(out, indent=1, default=float))
