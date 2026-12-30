"""Add one month to a published dataset, without the raw files of the earlier ones.

The published rows have every input the model needs, so the new month is calibrated with them. It is estimated as `dataset.build` estimates
its last month, and the months already published do not change. A full build would calibrate them again with the new month.

    python -m curtailment_cl.extend --unpack curtailment-cl-v1.0.parquet      rows of a release -> data/hourly/YYYY-MM.parquet
"""
import argparse
import warnings
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from . import dataset
from .config import OUT

LINKS = ("generation_name", "registry_key", "busbar")
DESIGN = ("mount", "effective_dc_ac", "shift_minutes")


def unpack(parquet, out=OUT):
    """One file per month, as `dataset.write` leaves them."""
    folder = Path(out) / "hourly"
    if folder.exists() and any(folder.iterdir()):
        raise SystemExit(f"{folder} already has months: move them away first")
    folder.mkdir(parents=True, exist_ok=True)
    db = duckdb.connect()
    db.execute(f"create view h as select * from read_parquet('{parquet}')")
    months = [m for m, in db.execute("select distinct date[:7] from h order by 1").fetchall()]
    for m in months:
        db.execute(f"copy (select * from h where date[:7] = '{m}' order by plant_id, time_utc) to '{folder / m}.parquet' (format parquet, compression zstd)")
    return months


def one_plant(p, month, registry, forecast, out=OUT):
    """Rows of the new month of one plant, and its line of plants.parquet."""
    new = dataset.inputs(p, (month,), registry, forecast)
    if new is None:
        return None
    old = pd.read_parquet(Path(out) / "hourly", filters=[("plant_id", "==", p["plant_id"])]).sort_values("time_utc")
    old = old[old.date.str[:7] < month].set_index("time_utc")
    old[old.select_dtypes("float").columns] = old.select_dtypes("float").astype("float64")
    old["status"] = old.status.astype(object)
    d = pd.concat([old[[*new.columns, "available_mwh", "status"]], new])
    if d.injected_mwh.max() < 0.5:
        return None
    fresh = pd.Series(d.date.str[:7] == month, d.index)
    past = d.available_mwh
    sun, units = dataset.designs(d, p["lat"], p["lon"])
    # Partial outages of the earlier months are known. Those of the new month do not matter here: it never calibrates itself
    d["available_mwh"], d["envelope_mwh"], d["model_envelope_mwh"], cap, design = dataset.estimate(
        d, sun, units, (d.status == "reduced").values, month, past)
    if d.available_mwh.isna().all():
        return None
    d["status"] = np.where(fresh, dataset.classify(d), d.status)
    d["zenith"] = sun.apparent_zenith
    rows, info = dataset.finish(d, p["plant_id"], cap, design)
    if len(old):
        info |= {k: p[k] for k in DESIGN}       # the design published is the usual one of all months, not the one of this month
    return rows[rows.date.str[:7] == month], info


def _job(job, month, registry, out):
    p, fc = job
    r = {p["registry_key"]: registry[p["registry_key"]]} if p["registry_key"] in registry else {}
    return one_plant(p | {"registry_key": p["registry_key"] if r else None}, month, r, fc, out)


def extend(month, out=OUT, workers=4):
    """(rows of the new month, plants, not covered). Reads the earlier months from `out`."""
    warnings.filterwarnings("ignore")
    have = sorted(f.stem for f in (Path(out) / "hourly").glob("*.parquet"))
    if have and have[-1] > month:
        raise SystemExit(f"the dataset already goes to {have[-1]}: a month before the last one needs a full build")
    have = [m for m in have if m < month]
    if not have or have[-1] != str(pd.Period(month) - 1):
        raise SystemExit(f"to add {month} the dataset has to end the month before, and it ends in {have[-1] if have else 'nothing'}")
    before = pd.read_parquet(Path(out) / "plants.parquet").set_index("plant_id")
    plants, (gen,), registry, fc = dataset.sources([month], workers)
    plants = plants.set_index("plant_id")
    # A plant can be missing from one source during a whole month: it keeps the name it had there. The busbar never moves
    for c in LINKS:
        was, now = before[c].reindex(plants.index), plants[c]
        plants[c] = was.where(was.notna(), now) if c == "busbar" else now.where(now.notna(), was)
    plants = plants.join(before[list(DESIGN)]).astype({c: object for c in LINKS})
    plants = plants.where(plants.notna(), None).reset_index()
    jobs = [(p | {"generation": {month: gen.get(p["generation_name"], {})}}, fc.xs(p["plant_id"]) if p["plant_id"] in fc.index.levels[0] else None)
            for p in plants.to_dict("records") if p["generation_name"] and p["busbar"]]
    with ProcessPoolExecutor(workers) as pool:
        done = [x for x in pool.map(partial(_job, month=month, registry=registry, out=out), jobs, chunksize=2) if x]
    hourly = pd.concat([x[0] for x in done], ignore_index=True)
    info = pd.DataFrame([x[1] for x in done])
    now = dataset.labels(plants.drop(columns=list(DESIGN)).merge(info, on="plant_id"))
    gone = before[~before.index.isin(now.plant_id)].reset_index()      # its earlier months stay published
    now = pd.concat([now, gone], ignore_index=True)[list(before.reset_index().columns)].sort_values("plant_id", ignore_index=True)
    missing = [n for i, n in zip(plants.plant_id, plants.name) if i not in set(info.plant_id)]
    return dataset.add_official(hourly, now, [month], workers), now, missing


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--unpack", type=Path, required=True)
    p.add_argument("--data", type=Path, default=OUT)
    a = p.parse_args(argv)
    months = unpack(a.unpack, a.data)
    print(f"{len(months)} months, {months[0]} to {months[-1]}")


if __name__ == "__main__":
    main()
