"""Where the bias of gate 1 comes from, read from the published web export alone: no key and no network.

    mkdir -p /tmp/export && git show fa935bb:web/data.tar.gz | tar xz -C /tmp/export
    uv run python tools/diagnose_gate1.py /tmp/export/data

It runs the contamination test of docs/MODEL_V4_PROTOCOL.md (section 2) and repeats gate 1 without the plants that share a connection
with a battery. It decides nothing: gates.json does."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from curtailment_cl.config import FLEET_SHARE, LIMITS, ORDER_BELOW, ORDER_MARGIN_MW, ZONES
from curtailment_cl.dataset import STATUS
from curtailment_cl.gates import score, within

TAIL = 25       # % of capacity, from the protocol
FREE = STATUS.index("unrestricted")


def load(src):
    """Unrestricted hours with an estimate, one row per plant and hour."""
    zone = {r: z for z, regions in ZONES.items() for r in regions}
    out = []
    for p in json.loads((src / "plants.json").read_text()):
        for month, h in json.loads((src / "p" / f"{p['id']}.json").read_text())["hours"].items():
            i = np.flatnonzero(np.array([s == FREE for s in h["status"]]))
            col = {k: np.array(h.get(k) or [None] * len(h["status"]), float)[i] for k in ("inj", "av", "ord", "say")}
            out.append(pd.DataFrame({"plant": p["id"], "zone": zone[p["region"]], "cap": p["peak"], "storage": p["storage"],
                                     "listed": p["in_registry"], "month": month, "at": i, **col}))
    d = pd.concat(out, ignore_index=True).dropna(subset=["av"])
    d["error"] = (d.av - d.inj) / d.cap * 100
    # The export has the hourly means of the order and of the stated power, not the share of the hour under a limit
    d["limited"] = (d.ord < ORDER_BELOW * d.say) & (d.ord < d.say - ORDER_MARGIN_MW)
    return d


def fleet(d, total=None):
    """Same rule as gates.fleet_error."""
    g = d.groupby(["month", "at"])[["av", "inj", "cap"]].sum()
    g = g[g.cap >= FLEET_SHARE * (total or d.drop_duplicates("plant").cap.sum())]
    return (g.av - g.inj) / g.cap * 100


def gate1(name, d, total=None):
    e = fleet(d, total)
    months = {m: score(x) for m, x in e.groupby("month")}
    outside = {m: s["bias"] for m, s in months.items() if not within(s)}
    print(f"{name:28s} {d.plant.nunique():4d} plants  {score(e)}  months outside the limits: {outside or 'none'}")


def contamination(name, d):
    tail = d.error > TAIL
    a, b = d.limited[tail].mean(), d.limited[~tail].mean()
    print(f"{name:28s} {tail.sum():6d} hours in the tail, {a:.2%} under a limiting order; {(~tail).sum():7d} others, {b:.2%}; ratio {a / b:.2f} (3 or more: contaminated)")


def main(src):
    d = load(src)
    print("Contamination test"), contamination("all plants", d), contamination("plants in the registry", d[d.listed])
    contamination("hours with an order known", d[d.ord.notna() & d.say.notna()])
    print(f"\nGate 1, limits {LIMITS}")
    total = d.drop_duplicates("plant").cap.sum()
    gate1("as published", d), gate1("without limiting orders", d[~d.limited], total), gate1("without battery plants", d[~d.storage])
    print("\nBias of the month, and how much of it each part adds")
    d["share"] = (d.av - d.inj) / d.groupby(["month", "at"]).cap.transform("sum") * 100
    hours = fleet(d)
    d = d.set_index(["month", "at"]).loc[lambda x: x.index.isin(hours.index)]
    n = hours.groupby("month").size()
    t = pd.DataFrame({"bias": hours.groupby("month").mean(), "tail": d.share[d.error > TAIL].groupby("month").sum() / n,
                      "battery": d.share[d.storage].groupby("month").sum() / n,
                      **{z: d.share[d.zone == z].groupby("month").sum() / n for z in ZONES}})
    print(t.fillna(0).round(2).to_string())


if __name__ == "__main__":
    main(Path(sys.argv[1]))
