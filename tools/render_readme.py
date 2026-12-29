"""Write the results block of README.md from data/gates.json and the zone errors in data/findings.json, so that no figure is typed by hand.
Only validation figures: the comparison with the registry is a finding and is not published here."""
import json
import re
from pathlib import Path

import pandas as pd

from curtailment_cl.gates import within

ROOT = Path(__file__).resolve().parent.parent
g = json.loads((ROOT / "data" / "gates.json").read_text())
months = sorted(g["gate1"]["months"])
zones = json.loads((ROOT / "data" / "findings.json").read_text())["zones"]
NAMES = {"norte_grande": ("Norte Grande (Arica a Antofagasta)", "Far north (Arica to Antofagasta)"),
         "norte_chico": ("Norte Chico (Atacama y Coquimbo)", "Near north (Atacama and Coquimbo)"),
         "centro": ("Centro (Valparaíso a Maule)", "Centre (Valparaíso to Maule)"), "sur": ("Sur (Ñuble a Los Ríos)", "South (Ñuble to Los Ríos)")}
f, m, g1 = g["gate1"]["fleet"], g["gate1"]["fleet_midday"], g["gate1"]
g2, passed = g["gate2"]["fleet"], [g[f"gate{i}"]["pass"] for i in range(1, 5)]
plants = len(pd.read_parquet(ROOT / "data" / "plants.parquet"))
capacity = pd.read_parquet(ROOT / "data" / "plants.parquet").observed_capacity_mw.sum() / 1000


def n(x, es, k=1):
    s = f"{x:.{k}f}"
    return s.replace(".", ",") if es else s


def ctl(es):
    c = g["gate4"]["placebo"]
    lo, hi = c["interval_90"]
    return f"{n(c['gap_pct_capacity'], es, 2)} [{n(lo, es, 2)}; {n(hi, es, 2)}]"


def bad_months(es):
    """The months that break a limit, with their bias: the whole period can pass and a month fail."""
    bad = [(k, v) for k, v in sorted(g["gate1"]["months"].items()) if not within(v)]
    if not bad:
        return ""
    of = len(g["gate1"]["months"])
    text = ", ".join(f"{k} ({'sesgo' if es else 'bias'} {n(v['bias'], es, 2)} %)" for k, v in bad)
    return f" ({len(bad)} de {of} meses fuera del límite: {text})" if es else f" ({len(bad)} of {of} months outside the limit: {text})"


def block(es):
    word = {True: ("pasa", "**no pasa**"), False: ("passes", "**fails**")}[es]
    st = [word[0] if p else word[1] for p in passed]
    row = lambda name, s: f"| {name} | {s['hours']:,} | {n(s['rmse'], es)} | {n(s['mae'], es)} | {n(s['bias'], es)} |".replace(",", "." if es else ",", 1 if s["hours"] > 999 else 0)
    if es:
        head = (f"**{plants} centrales, {n(capacity, es)} GW de capacidad observada, {months[0]} a {months[-1]}.** En las horas sin restricción, el modelo reproduce la "
                f"generación de la flota con un error medio de {n(f['mae'], es)} % de la capacidad.")
        t = ["| Error en horas sin restricción, % de la capacidad | Horas | RMSE | MAE | Sesgo |", "|---|---|---|---|---|",
             "| Límite | | 11,0 | 7,0 | ±4,0 |", row("Flota", f), row("Flota, solo mediodía (horas 11 a 16)", m),
             *[row(f"{NAMES[z][0]}: {v['plants']} centrales", v["error"]) for z, v in zones.items()]]
        tail = [(f"Una central suelta se equivoca más: MAE mediano de {n(g1['median_plant_mae'], es)} %. "
                f"{g1['plants_passed']} de {g1['plants_tested']} cumplen los tres límites por sí solas."), "",
                "| Prueba de validación | Resultado |", "|---|---|",
                f"| 1. ¿El modelo reproduce la generación cuando no hay restricciones? | {st[0]}{bad_months(es)} |",
                f"| 2. ¿Un segundo método, que no usa radiación, obtiene resultados similares? | {st[1]} (MAE {n(g2['mae'], es)} %, sesgo {n(g2['bias'], es)} %; criterio redefinido en la versión 2: con el anterior no pasa) |",
                f"| 3. ¿Los resultados son consistentes con el registro oficial? | {st[2]} |",
                f"| 4. ¿La diferencia observada se relaciona con las condiciones del sistema? | {st[3]} (centrales de control: {ctl(es)} % de la capacidad; debía incluir el cero) |"]
        end = "Las cuatro pasan." if all(passed) else \
            "**Como no pasan las cuatro, ninguna diferencia se presenta como vertimiento.**"
    else:
        head = (f"**{plants} plants, {n(capacity, es)} GW of observed capacity, {months[0]} to {months[-1]}.** In unrestricted hours the model reproduces fleet "
                f"generation with a mean error of {n(f['mae'], es)} % of capacity.")
        t = ["| Error in unrestricted hours, % of capacity | Hours | RMSE | MAE | Bias |", "|---|---|---|---|---|",
             "| Limit | | 11.0 | 7.0 | ±4.0 |", row("Fleet", f), row("Fleet, midday only (hours 11 to 16)", m),
             *[row(f"{NAMES[z][1]}: {v['plants']} plants", v["error"]) for z, v in zones.items()]]
        tail = [(f"A single plant does worse: median MAE of {n(g1['median_plant_mae'], es)} %. "
                f"{g1['plants_passed']} of {g1['plants_tested']} meet the three limits on their own."), "",
                "| Validation test | Result |", "|---|---|",
                f"| 1. Does the model reproduce generation when there are no restrictions? | {st[0]}{bad_months(es)} |",
                f"| 2. Does a second method, which uses no irradiance, give similar results? | {st[1]} (MAE {n(g2['mae'], es)} %, bias {n(g2['bias'], es)} %; test redefined in version 2: it fails the earlier one) |",
                f"| 3. Are the results consistent with the official registry? | {st[2]} |",
                f"| 4. Is the observed difference related to the state of the system? | {st[3]} (control plants: {ctl(es)} % of capacity; it had to include zero) |"]
        end = "All four pass." if all(passed) else "**Since not all four pass, no difference is presented as curtailment.**"
    return "\n".join([head, "", *t, "", *tail, "", end])


p = ROOT / "README.md"
s = p.read_text()
for lang in ("es", "en"):
    a, b = f"<!-- results:{lang}:start -->", f"<!-- results:{lang}:end -->"
    s = re.sub(re.escape(a) + ".*?" + re.escape(b), lambda _, a=a, b=b, t=lang: f"{a}\n{block(t == 'es')}\n{b}", s, flags=re.DOTALL)
p.write_text(s)
