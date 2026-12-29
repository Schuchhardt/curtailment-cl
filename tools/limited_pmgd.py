"""Which control plants were held at the cap that the Coordinador put on 121 small plants (PMGD) in November 2026. No list of them was found,
so they are told by their output. Writes curtailment_cl/limited_pmgd.json, which docs/DECEMBER_2026_PROTOCOL.md freezes: run on November 2026
only, never on the test month.

A plant is in the list when its median output of hours 11 to 17 was 12 to 20 % of its observed capacity on 10 or more of the 19 days from 12 to
30 November. `--check` applies the same rule to the other months, where there was no such cap."""
import argparse
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
MONTH, LOW, HIGH, DAYS = "2026-11", 0.12, 0.20, 10


def held(daily, month):
    x = daily[daily.date.between(f"{month}-12", f"{month}-30") & daily.output.between(LOW, HIGH)]
    n = x.groupby("plant_id").size()
    return sorted(int(i) for i in n[n >= DAYS].index)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--check", action="store_true")
    check = a.parse_args().check
    p = pd.read_parquet(ROOT / "data" / "plants.parquet").set_index("plant_id")
    months = sorted(f.stem for f in (ROOT / "data" / "hourly").glob("*.parquet") if f.stem <= MONTH) if check else [MONTH]
    for m in months:
        h = pd.read_parquet(ROOT / "data" / "hourly" / f"{m}.parquet", columns=["plant_id", "date", "hour", "injected_mwh"])
        h = h[h.hour.between(11, 17)].astype({"date": str})
        ids = held(h.assign(output=h.injected_mwh / h.plant_id.map(p.observed_capacity_mw)).groupby(["plant_id", "date"]).output.median().reset_index(), m)
        print(m, len(ids), "plants,", int(p.in_registry[ids].sum()), "in the registry")
    if not check:
        (ROOT / "curtailment_cl" / "limited_pmgd.json").write_text(json.dumps(ids) + "\n")
