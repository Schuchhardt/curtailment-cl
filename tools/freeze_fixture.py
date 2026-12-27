"""Cut a small frozen sample of the dataset for the tests: few plants, every month, same layout as data/.

    uv run python tools/freeze_fixture.py [--source data] [--out fixtures] [--max-mb 6]

Writes hourly/YYYY-MM.parquet, plants.parquet, plants.csv and expected.json (what the gates say on the sample).
The sample is for testing the code. Its gate results are not the results of the project: those are in data/gates.json.
"""
import argparse
import shutil
from pathlib import Path

import numpy as np

from curtailment_cl import dataset, gates
from curtailment_cl.config import OUT, ROOT

BOOTSTRAP = 40  # gate 4 resamples; fewer than the published run, so that the tests stay fast
SHARE = {"registry": 0.5, "small": 0.35, "storage": 0.15}


def choose(h, plants, n):
    """n plants, the same ones every time: each group sorted by capacity and sampled at even steps.
    Only plants present in the largest number of months."""
    months = h.groupby("plant_id").date.agg(lambda s: s.str[:7].nunique())
    p = plants[plants.plant_id.isin(months.index[months == months.max()])]
    p = p.sort_values(["observed_capacity_mw", "plant_id"])
    groups = {"registry": p[p.in_registry & ~p.storage_coupled], "small": p[~p.in_registry & ~p.storage_coupled],
              "storage": p[p.storage_coupled]}
    ids = []
    for name, g in groups.items():
        k = min(max(round(n * SHARE[name]), 1), len(g))
        steps = np.floor((np.arange(k) + 0.5) * len(g) / max(k, 1)).astype(int)
        ids += [int(i) for i in g.plant_id.iloc[steps]]
    return sorted(ids)


def pseudonymise(h, plants):
    """The sample tests code, so it carries no plant names. Coordinates stay at 0.1 degrees: gate 2 needs the sun."""
    ids = {old: new for new, old in enumerate(plants.plant_id, 1)}
    p = plants.copy()
    p["plant_id"] = p.plant_id.map(ids)
    p["name"] = [f"Plant {i}" for i in p.plant_id]
    p[["lat", "lon"]] = p[["lat", "lon"]].round(1)
    for c in ("commune", "owner", "generation_name", "registry_key", "busbar", "busbar_code"):
        p[c] = None
    return h.assign(plant_id=h.plant_id.map(ids)), p


def freeze(source=OUT, out=ROOT / "fixtures", max_mb=6):
    h, plants = dataset.read(source)
    n = min(40, len(plants))
    while True:
        ids = choose(h, plants, n)
        shutil.rmtree(out / "hourly", ignore_errors=True)
        dataset.write(*pseudonymise(h[h.plant_id.isin(ids)], plants[plants.plant_id.isin(ids)]), out)
        size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
        if size <= max_mb:
            break
        if n <= 3:
            raise SystemExit(f"cannot fit under {max_mb} MB: {len(ids)} plants take {size:.1f} MB")
        n = max(3, min(n - 1, int(n * max_mb / size)))
    sample = dataset.read(out)  # as stored, which is what the tests read
    dataset.write_json("expected.json", {"plant_ids": sorted(int(i) for i in sample[1].plant_id), "rows": len(sample[0]),
                                         "months": sorted(sample[0].date.str[:7].unique()), "bootstrap": BOOTSTRAP,
                                         "gates": gates.run(*sample, n=BOOTSTRAP)}, out)
    print(f"{len(ids)} plants, {len(sample[0]):,} rows, {size:.2f} MB in {out}")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--source", type=Path, default=OUT)
    a.add_argument("--out", type=Path, default=ROOT / "fixtures")
    a.add_argument("--max-mb", type=float, default=6)
    freeze(**vars(a.parse_args()))
