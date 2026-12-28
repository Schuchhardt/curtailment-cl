"""The part of gate 4 that the published web export can decide by zone: no key and no network.

    mkdir -p /tmp/export && tar xzf web/data.tar.gz -C /tmp/export
    uv run python tools/zone_contrasts.py /tmp/export/data

Gate 4 asks for three contrasts and a regression. The contrasts need price, output and estimate, which the export has. The regression and
gate 2 need irradiance and the envelopes, which it does not: `curtailment gates` runs them on the full dataset. A zone whose contrasts fail
fails gate 4 whatever its regression says. It decides nothing: gates.json does."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from curtailment_cl.config import ZONES
from curtailment_cl.dataset import STATUS
from curtailment_cl.gates import matched_gap, matched_gap_interval

USED = [STATUS.index("zero_price"), STATUS.index("unrestricted")]


def load(src):
    """Zero-price and unrestricted hours of comparable plants, with the columns that matched_gap reads."""
    zone, prices, out = {r: z for z, regions in ZONES.items() for r in regions}, {}, []
    for p in json.loads((src / "plants.json").read_text()):
        if p["storage"] or p["understated"]:
            continue
        if p["busbar"] not in prices:
            prices[p["busbar"]] = json.loads((src / "b" / f"{p['busbar']}.json").read_text())
        for month, h in json.loads((src / "p" / f"{p['id']}.json").read_text())["hours"].items():
            if "av" not in h:       # a month without any estimate
                continue
            i = np.flatnonzero(np.isin([-1 if s is None else s for s in h["status"]], USED))
            col = {k: np.array(v, float)[i] for k, v in (("inj", h["inj"]), ("av", h["av"]), ("price_usd_mwh", prices[p["busbar"]][month]))}
            out.append(pd.DataFrame({"plant_id": p["id"], "zone": zone[p["region"]], "listed": p["in_registry"], "cap": p["peak"], "month": month,
                                     "date": [f"{month}-{k // 24 + 1:02d}" for k in i], "hour": i % 24 + 1,
                                     "status": [STATUS[h["status"][k]] for k in i], **col}))
    d = pd.concat(out, ignore_index=True)
    d = d[d.av > 0.15 * d.cap]
    return d.assign(y=(d.av - d.inj) / d.cap * 100)


def contrasts(name, d):
    odd, r = d.plant_id % 2 == 1, []
    for x in (d[d.listed], d[~d.listed], d[~d.listed & odd]):
        r.append((round(matched_gap(x), 2), matched_gap_interval(x), x.plant_id.nunique()))
    (_, a, _), *controls = r
    ok = a[0] > 0 and all(c[0] <= 0 <= c[1] and a[0] > c[1] for _, c, _ in controls)
    print(f"{name:13s} " + "  ".join(f"{t} {g:5.2f} [{i[0]:5.2f}, {i[1]:5.2f}] {k:3d} plants" for t, (g, i, k) in zip(("registry", "control", "held out"), r)) +
          f"  contrasts {'met' if ok else 'NOT met'}")


def main(src):
    d = load(src)
    contrasts("country", d)
    for z in ZONES:
        contrasts(z, d[d.zone == z])


if __name__ == "__main__":
    main(Path(sys.argv[1]))
