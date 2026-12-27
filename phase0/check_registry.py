# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "openpyxl"]
# ///
"""Phase 0, throwaway: is the official curtailment registry equal to
max(0, day-ahead forecast - generation)?  Run fetch.sh first."""
import csv, datetime as dt, re, unicodedata
from pathlib import Path

import numpy as np
import openpyxl

DATA = Path(__file__).parent / "data"
# registry name -> "Llave" in the generation file, both normalised
ALIAS = {
    "PFVANDES": "PFVANDESSOLAR", "PFVANDES2A": "PFVANDESSOLARIIA", "PFVANDES2B": "PFVANDESSOLARIIB",
    "PFVANDESIV": "PFVANDESSOLARIV", "PFVDIEGOALMAGROSUR": "PFVDIEGODEALMAGROSUR", "PFVBOLERO1": "PFVBOLERO",
    "PFVSANPEDROGPG": "PFVGPGSANPEDRO", "PFVLALACKAMA": "PFVLALACKAMAI", "PFVLALACKAMA2": "PFVLALACKAMAII",
    "PFVCONEJO": "PFVCONEJOSOLAR", "PFVDONACARMEN": "PFVDONACARMENSOLAR", "PFVELROMERO": "ELROMERO",
    "PFVGRANJA": "PFVGRANJASOLAR", "PFVLAHUAYCA2": "PFVLAHUAYCAII", "PFVLOSLOROS": "PARQUESOLARLOSLOROS",
    "PFVPAMPATIGRE": "PAMPATIGRE", "PFVPOZOALMONTE2": "PFVPOZOALMONTESOLARII",
    "PFVPOZOALMONTE3": "PFVPOZOALMONTESOLARIII", "PFVPUERTOSECO": "PFVPUERTOSECOSOLAR",
    "PFVSALVADOR": "ELSALVADORSOLAR", "PFVSANANDRES": "SANANDRESSOLAR", "PFVSANTIAGOSOLAR": "SANTIAGOSOLAR",
    "PFVTAMAYA": "TAMAYASOLAR", "PFVVALLEESCONDIDO": "VALLEESCONDIDO",
}


def norm(s):
    s = unicodedata.normalize("NFKD", s.upper()).encode("ascii", "ignore").decode()
    s = re.sub(r"[^A-Z0-9]", "", s)
    return ALIAS.get(s, s)


def number(s):
    return float((s or "0").replace(".", "").replace(",", "."))


def hours(row, start):
    return np.array([x if isinstance(x, (int, float)) else 0.0 for x in row[start:start + 24]])


def generation(month):
    out = {}
    with open(DATA / f"generation_2026_{month}.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["Tipo"] == "Solar":
                out[norm(r["Llave"]), r["Fecha"]] = np.array([number(r[f"Hora {i}"]) for i in range(1, 25)])
    return out


def registry(month):
    out, day, col = {}, None, None
    wb = openpyxl.load_workbook(DATA / f"registry_2026_{month}.xlsx", read_only=True, data_only=True)
    for row in wb["Resumen-DiarioHorario-Solar"].iter_rows(values_only=True):
        for x in row:
            if isinstance(x, dt.datetime):
                day = x.date().isoformat()
        if "Central/Hora" in row:
            col = next(j for j, x in enumerate(row) if x == 1)
        name = next((x for x in row if isinstance(x, str) and x.startswith("PFV")), None)
        if name:
            out[name, day] = hours(row, col)
    return out


def forecasts():
    for f in sorted((DATA / "prg").glob("PRG*.xlsx")):
        d = re.search(r"PRG(\d\d)(\d\d)(\d\d)", f.name)
        day = f"20{d[1]}-{d[2]}-{d[3]}"
        for row in openpyxl.load_workbook(f, read_only=True, data_only=True)["ERV"].iter_rows(values_only=True):
            if len(row) > 25 and isinstance(row[1], str):
                yield row[1], day, hours(row, 2)


G, V = generation("02"), registry("02")
F, g, v, names, missing = [], [], [], set(), set()
for name, day, f in forecasts():
    if (name, day) in V:
        if (norm(name), day) not in G:
            missing.add(name)
            continue
        names.add(name)
        F.append(f); g.append(G[norm(name), day]); v.append(V[name, day])
F, g, v = map(np.concatenate, (F, g, v))
e = np.maximum(0, F - g)
on = v > 1
print(f"[1] registry vs max(0, forecast - generation): {len(names)} plants, unmatched {sorted(missing)}")
print(f"    hours with registry > 1 MWh: {on.sum()};  registry {v[on].sum():.0f} MWh;  recomputed {e[on].sum():.0f} MWh")
err = abs(v - e)[on]
print(f"    corr {np.corrcoef(v[on], e[on])[0, 1]:.3f}; median abs diff {np.median(err):.2f} MWh; "
      f"within 5% or 1 MWh: {np.mean(err < np.maximum(1, .05 * v[on])):.0%}")
off = (v == 0) & (F > 5)
d = (F - g)[off]
print(f"[2] hours with registry = 0 and forecast > 5 MW: {off.sum()}; forecast bias {d.sum() / g[off].sum():+.1%} of "
      f"generation; MAE {abs(d).mean() / g[off].mean():.0%} of mean generation")

G, V = generation("03"), registry("03")
print(f"[3] March 2026 registry, solar: {sum(x.sum() for x in V.values()) / 1e3:.2f} GWh, "
      f"{len({k for k, _ in V})} units; solar keys in generation file: {len({k for k, _ in G})}")
tot = free = 0
rows = {}
for (k, day), x in V.items():
    if (norm(k), day) in G:
        r = rows.setdefault(k, [0, 0, 0.0, 0.0])
        r[0] += 8; r[1] += int((x[10:18] == 0).sum()); r[2] += x.sum(); r[3] += G[norm(k), day].sum()
print(f"    hours 11-18 with registry = 0, all matched plants ({len(rows)}): "
      f"{sum(r[1] for r in rows.values()) / sum(r[0] for r in rows.values()):.0%}")
for k, r in sorted(rows.items(), key=lambda t: -t[1][3])[:10]:
    print(f"    {k:24s} free {r[1]:3d}/{r[0]} h   registry {r[2] / 1e3:5.1f} GWh   generation {r[3] / 1e3:5.1f} GWh")
