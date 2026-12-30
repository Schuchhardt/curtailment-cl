"""curtailment fetch|build|gates|findings|siting|all --from 2025-04 --to 2026-11

`extend --to 2026-12` adds that month to the dataset in data/ and leaves the others as they are: it needs the raw files of that month only."""
import argparse
import sys

import pandas as pd

from .config import OUT, START


def month_range(a, b):
    return [str(p) for p in pd.period_range(a, b, freq="M")]


def main(argv=None):
    p = argparse.ArgumentParser(prog="curtailment", description=__doc__)
    p.add_argument("command", choices=["fetch", "build", "gates", "findings", "siting", "extend", "all"])
    p.add_argument("--from", dest="start", default=START)
    p.add_argument("--to", dest="end", default=str(pd.Timestamp.now().to_period("M") - 1), help="default: last month")
    p.add_argument("--no-forecast", action="store_true", help="skip the day-ahead programme (about 200 requests a month)")
    a = p.parse_args(argv)
    if a.start > a.end:
        p.error(f"--from {a.start} is after --to {a.end}")
    months, run = month_range(a.start, a.end), lambda c: a.command in (c, "all")
    if run("fetch"):
        from .ingest import fetch
        fetch.sky(months)
        fetch.prices(months)
        for m in months:
            print("fetch", m, flush=True)
            fetch.everything(m, not a.no_forecast)
    if run("build"):
        from . import dataset, siting
        h, plants, missing = dataset.build(months)
        dataset.write(h, plants)
        siting.write_prices(siting.raw_prices())
        print(f"{len(h):,} plant-hours, {len(plants)} plants; not covered: {missing}")
    if a.command == "extend":
        from . import dataset, extend, siting
        h, plants, missing = extend.extend(a.end)
        dataset.write(h, plants, keep=True)
        siting.add_prices(a.end)
        print(f"{a.end}: {len(h):,} plant-hours, {h.plant_id.nunique()} plants; not covered: {missing}")
    if run("gates"):
        from . import dataset, december, gates
        h, plants = dataset.read()
        g = gates.run(h, plants)
        dataset.write_json("gates.json", g)
        for k in ("gate1", "gate2", "gate3", "gate4"):
            print(k, "PASS" if g[k]["pass"] else "FAIL")
        if december.due(h):
            r = december.run(h, plants)
            dataset.write_json("december.json", r)
            print("\n".join(december.notes(r)))
    if run("findings"):
        from . import dataset, findings
        dataset.write_json("findings.json", findings.run(*dataset.read()))
        print("wrote", OUT / "findings.json")
    if run("siting"):
        from . import siting
        siting.build()
    return 0


if __name__ == "__main__":
    sys.exit(main())
