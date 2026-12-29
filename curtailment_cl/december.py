"""The December 2026 test, as docs/DECEMBER_2026_PROTOCOL.md fixes it: the four gates on that month alone.

`curtailment gates` runs it when December 2026 is the last month of the dataset, and only then: in later builds the month is calibrated
with the ones after it too, and that is another estimate. The result is data/december.json. It never changes gates.json."""
import json
import math
import zlib
from pathlib import Path

import pandas as pd

from . import gates
from .config import TEST_MONTH
from .export import clean

GROUPS = ("curtailable", "placebo", "placebo_held_out")
# Small plants held at a cap by the Coordinador since 10 November 2026, listed from their output of that month: tools/limited_pmgd.py, rule 13
LIMITED = json.loads((Path(__file__).parent / "limited_pmgd.json").read_text())


def due(h):
    """Is the test month the last one of the dataset?"""
    return h.date.max()[:7] == TEST_MONTH


def in_test_block(lat, lon):
    """Squares of 0.5 degrees of docs/CLOUD_PROTOCOL.md. Coordinates as plants.parquet has them, with three decimals: two plants lie so
    close to an edge that more decimals move them to the other side."""
    return zlib.crc32(f"{math.floor(2 * round(lat, 3))}:{math.floor(2 * round(lon, 3))}".encode()) % 2 == 1


def coverage(h, month=TEST_MONTH):
    """Days of the month with data of each source. Without all of them the gates are not computed, so that nobody sees half a result."""
    x = h[h.date.str[:7] == month]
    out = {"days": pd.Period(month).days_in_month}
    for name, col in (("generation", "injected_mwh"), ("price", "price_usd_mwh"), ("registry", "registry_mwh"), ("estimate", "available_mwh")):
        v = x[x[col] > 0] if name == "generation" else x[x[col].notna()]
        out[name] = int(v.date.nunique())
    out["complete"] = all(out[k] == out["days"] for k in ("generation", "price", "registry", "estimate"))
    return out


def outcome(gate, enough):
    """Too little data is not a pass, and not a failure of the model either."""
    return "not decided" if not enough else "pass" if gate["pass"] else "fail"


def control(x, n):
    """Gap of one group of plants at zero price, with the hours behind it."""
    hours = gates.matched_hours(x)
    if not hours["cells"]:
        return {"plants": int(x.plant_id.nunique()), **hours}
    return {"gap_pct_capacity": round(gates.matched_gap(x), 2), "interval_90": gates.matched_gap_interval(x, n),
            "plants": int(x.plant_id.nunique()), **hours}


def judge(d, n=200):
    """The four gates on the rows of `d`, each with its outcome and the hours and plants behind it."""
    out, free = {}, d[d.status == "unrestricted"]
    enough = len(gates.fleet_error(free)) > 0
    out["gate1"] = {**(gates.gate1(d) if enough else {}), "plants": int(free.plant_id.nunique()), "plant_hours": len(free)}
    out["gate1"].pop("passed_plant_ids", None)
    out["gate1"]["outcome"] = outcome(out["gate1"], enough)

    clear = gates.clear_hours(d)
    out["gate2"] = {**(gates.gate2(d) if len(clear) else {}), "plants": int(clear.plant_id.nunique())}
    out["gate2"]["outcome"] = outcome(out["gate2"], len(clear) > 0)

    listed = d[(d.status == "registry") & d.comparable]
    enough = listed.registry_mwh.sum() > 0
    out["gate3"] = {**(gates.gate3(d) if enough else {}), "plants": int(listed.plant_id.nunique()), "plant_hours": len(listed)}
    out["gate3"]["outcome"] = outcome(out["gate3"], enough)

    x = gates.gap_hours(d)
    hours = {name: gates.matched_hours(x[sel]) for name, sel in gates.groups(x)}
    enough = all(hours[g]["cells"] for g in GROUPS)
    g4 = gates.gate4(d, n) if enough else {}
    g4.pop("placebo_by_zone", None)
    for g in GROUPS:
        g4[g] = {**g4.get(g, {}), **hours[g]}
    out["gate4"] = {**g4, "outcome": outcome(g4, enough)}
    return out


def run(h, plants, n=200, month=TEST_MONTH):
    out = {"protocol": "docs/DECEMBER_2026_PROTOCOL.md", "month": month, "coverage": coverage(h, month)}
    if not out["coverage"]["complete"]:
        return clean(out)
    every = gates.join(h[h.date.str[:7] == month], plants)
    d = every[~every.plant_id.isin(LIMITED)]
    out["left_out"] = {"why": "held at a cap by the grid operator", "plants": int(every.plant_id.nunique() - d.plant_id.nunique())}
    out["gates"] = judge(d, n)
    # From here on: reported, does not decide
    out["gates_with_every_plant"] = judge(every, n)
    out["zones"] = {z: judge(x, n) for z, x in d.groupby("zone")}
    noon = d[(d.status == "unrestricted") & d.hour.between(11, 16)]
    bias = ((noon.available_mwh - noon.injected_mwh) / noon.cap * 100).groupby(noon.plant_id).mean().abs()
    out["average_plant_midday"] = {"absolute_bias": round(float(bias.mean()), 2), "plants": len(bias), "plant_hours": len(noon)}
    x = gates.gap_hours(d)
    test = x.plant_id.isin(plants.plant_id[[in_test_block(a, b) for a, b in zip(plants.lat, plants.lon)]])
    by = dict(gates.groups(x))
    out["controls_of_test_blocks"] = {g: control(x[by[g] & test], n) for g in ("placebo", "placebo_held_out")}
    return clean(out)


def notes(r):
    """Lines for the release notes."""
    lines = ["", f"## Test of {r['month']}", ""]
    if "gates" not in r:
        c = r["coverage"]
        lacking = ", ".join(f"{k} {c[k]} of {c['days']} days" for k in ("generation", "price", "registry", "estimate") if c[k] < c["days"])
        return [*lines, f"**Not run: the month is incomplete ({lacking}).** Its gates were not computed.", ""]
    lines += [("The model was frozen before this month was published. These are the gates on this month alone; the rules are in "
               f"`{r['protocol']}` and all the figures in `december.json`."), "",
              f"The small plants that the grid operator held at a cap ({r['left_out']['plants']}) are left out, by a list fixed before the month was seen. The last column puts them back.",
              "", "| Gate | This month alone | With every plant |", "|---|---|---|"]
    lines += [f"| {g[-1]} | {v['outcome']} | {r['gates_with_every_plant'][g]['outcome']} |" for g, v in r["gates"].items()]
    return [*lines, "", ("The gates were made for the whole period: of the 20 months before this one, taken one at a time, 19 pass gate 1, 15 gate 2, "
             "13 gate 3, 3 gate 4, and 2 pass all four."), "",
            "\"Not decided\" means too few hours to tell. The table above, on the whole period, decides the wording.", ""]
