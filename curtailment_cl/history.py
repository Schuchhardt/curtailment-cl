"""Years before April 2025, as a series of its own (docs/HISTORY_PROTOCOL.md).

    python -m curtailment_cl.history build|gates|publish [--data data/history]

build     data/history/raw -> data/history: the published model, NSRDB irradiance as it comes, no cloud curve
gates     the same gates and limits, on each year and on the whole history
publish   the joined years only: web/public/history.json for the viewer, dist/history/ for a release

The source files are downloaded with tools/history/. Nothing here reads or writes the published series.
"""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

from . import config
from .gates import within

HISTORY = config.ROOT / "data" / "history"
START, END = "2022-01", "2025-03"
JOINED = ("2024", "2025")       # rule 4 of the protocol: gate 1 for the fleet and gate 3 within limits
# Plants whose series changed its name in February 2022. No day has energy under both names.
RENAMED = {"ANDES SOLAR": "PFV ANDES SOLAR", "MARIA ELENA FV": "PFV MARIA ELENA", "LA HUAYCA II": "PFV LA HUAYCA II",
           "URIBE SOLAR": "PFV URIBE SOLAR", "FV BOLERO": "PFV BOLERO"}


def one_name(series):
    """Joins the two names of a plant. Raises if a day has energy under both."""
    for old, new in RENAMED.items():
        for day, v in series.pop(old, {}).items():
            w = series.setdefault(new, {}).get(day)
            if w is not None and sum(w) > 0 and sum(v) > 0:
                raise ValueError(f"{old} and {new} both have energy on {day}")
            series[new][day] = v if w is None or sum(v) > 0 else w
    return series


def _generation(path):
    from .ingest import parse
    return one_name(parse.read_generation(path))


def _use(root):
    """Points this process at the folder of the history and takes the cloud curve out."""
    from . import dataset, instructions
    from .ingest import fetch, parse
    for m in (config, dataset, instructions, fetch, parse):
        m.RAW = Path(root) / "raw"
    dataset.under_cloud = lambda sky, lat, lon: sky
    return dataset


def _job(job, months, registry, root):
    """A worker is a new process: it has to be pointed at the folder too."""
    x = _use(root)._job(job, months, registry)
    if x is None:
        return None
    h = x[0]
    num = h.select_dtypes("float").columns
    h[num] = h[num].astype("float32")       # three years of the whole country do not fit in memory otherwise
    return h, x[1]


def build(root=HISTORY, start=START, end=END, workers=6):
    from functools import partial

    from .cli import month_range
    dataset = _use(root)
    job, reader = dataset._job, dataset.parse

    class Reader:       # the same module with one function changed, so that workers still find the original
        def __getattr__(self, name):
            return _generation if name == "read_generation" else getattr(reader, name)
    dataset.parse, dataset._job = Reader(), partial(_job, root=str(root))
    try:
        h, plants, missing = dataset.build(month_range(start, end), workers)
    finally:
        dataset.parse, dataset._job = reader, job
    dataset.write(h, plants, Path(root))
    print(f"{len(h):,} plant-hours, {len(plants)} plants; not covered: {missing}")


def gates(root=HISTORY):
    from . import dataset
    from . import gates as g
    h, plants = dataset.read(Path(root))
    year, out = h.date.str[:4], {}
    for y in [*sorted(year.unique()), "all"]:
        out[y] = g.run(h if y == "all" else h[year == y], plants)
        print(y, {k: out[y][k]["pass"] for k in ("gate1", "gate2", "gate3", "gate4")}, "joined" if joins(out[y]) else "not joined", flush=True)
    dataset.write_json("gates.json", out, Path(root))


def joins(g):
    return within(g["gate1"]["fleet"]) and g["gate3"]["pass"]


def summary(gates):
    """What the viewer shows of each year, joined or not."""
    out = []
    for y, g in gates.items():
        if y == "all":
            continue
        a, c, p = g["gate1"], g["gate3"], g["gate4"]
        months = sorted(m for m in c["months"] if m[:4] == y)
        out.append({"from": months[0], "to": months[-1], "mae": a["fleet"]["mae"], "bias": a["fleet"]["bias"], "registry_gwh": c["registry_gwh"],
                    "physical_gwh": c["physical_gwh"], "ratio": c["ratio"], "joined": joins(g),
                    "passes": [within(a["fleet"]), g["gate2"]["pass"], c["pass"], p["pass"]],
                    "months_outside": sorted(m for m, s in a["months"].items() if m[:4] == y and not within(s))})
    return out


def publish(root=HISTORY, web=config.ROOT / "web" / "public" / "history.json", dist=config.ROOT / "dist" / "history"):
    from . import dataset, export, findings
    from .gates import join
    root = Path(root)
    g = json.loads((root / "gates.json").read_text())
    wrong = [y for y in g if y != "all" and joins(g[y]) != (y in JOINED)]
    if wrong:
        raise SystemExit(f"the gates of {wrong} do not match JOINED")
    h, plants = dataset.read(root)
    h = h[h.date.str[:4].isin(JOINED)]
    d = join(h, plants, drop=findings.UNREAD)
    d["month"] = d.date.str[:7]
    x = d[d.comparable & d.in_registry]
    r, f = x[x.status == "registry"], x[x.status == "unrestricted"]
    k = f.injected_mwh.sum() / f.available_mwh.sum()        # same correction as the published figures
    total = findings.registry_hours(d)
    low, high = total["interval_90_gwh"]
    export.write(web, {"plants": h.plant_id.nunique(), "listed": total["plants"], "registry": r.registry_mwh.sum(),
                       "gap": {**export.gap(r, k), "low": low * 1e3, "high": high * 1e3},
                       "months": export.by_month(r, lambda v: {"registry": v.registry_mwh.sum(), **export.gap(v, k)}), "years": summary(g)})
    shutil.rmtree(dist, ignore_errors=True)
    dist.mkdir(parents=True)
    # No forecast or orders for these years: those columns are empty
    out = h.sort_values(["plant_id", "time_utc"]).dropna(axis=1, how="all")
    out.to_parquet(dist / "curtailment-cl-history-2024-01_2025-03.parquet", index=False, compression="zstd", row_group_size=50000)
    plants[plants.plant_id.isin(h.plant_id.unique())].to_csv(dist / "plants.csv", index=False)
    shutil.copy(root / "gates.json", dist / "gates.json")
    (dist / "README.md").write_text(readme(len(out), out.plant_id.nunique(), out.date.min(), out.date.max(), summary(g)))
    files = sorted(dist.iterdir())
    (dist / "SHA256SUMS").write_text("".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in files))
    for p in [web, *files]:
        print(f"{p.stat().st_size / 1e6:8.2f} MB  {p}")


def readme(rows, plants, first, last, years):
    mark = ("FAIL", "pass")
    table = [f"| {y['from']} to {y['to']} | {y['mae']:.1f} / {y['bias']:+.1f} | {y['registry_gwh']:,.0f} → {y['physical_gwh']:,.0f} ({y['ratio'] - 1:+.0%}) | "
             + " | ".join(mark[bool(p)] for p in y["passes"]) + f" | {'yes' if y['joined'] else '**no**'} |" for y in years]
    return "\n".join([
        "# curtailment-cl, history", "", f"{plants} solar plants in Chile, {first} to {last} (local dates), {rows:,} plant-hours.", "",
        ("**This is not the start of the main series.** The irradiance comes from another satellite product (NSRDB, NREL) and there is no cloud curve. Do not join the "
        "two files to measure a change over time."), "",
        ("**Gate 4, the control, fails in these years.** Hours with `status` `zero_price` must not be read as curtailment. Only the hours with `status` `registry` can be compared with "
        "the official registry."), "",
        "| Period | Fleet error, MAE / bias, % of capacity | Registry → physical gap, GWh | Gate 1, fleet | Gate 2 | Gate 3 | Gate 4 | In this file |", "|---|---|---|---|---|---|---|---|", *table, "",
        ("`time_utc` is the end of the hour. PFV Bolero is missing, and so are plants that closed or changed their name. Prices before 15 July 2024 come from the operator's historic page, matched by the "
        "official name of the busbar and not verified against common days."), "",
        "Sources: Coordinador Eléctrico Nacional, NSRDB (NREL), NASA POWER. Rules and results: docs/HISTORY_PROTOCOL.md.", ""])


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=["build", "gates", "publish"])
    p.add_argument("--data", type=Path, default=HISTORY)
    p.add_argument("--from", dest="start", default=START)
    p.add_argument("--to", dest="end", default=END)
    a = p.parse_args(argv)
    if a.command == "build":
        build(a.data.resolve(), a.start, a.end)
    else:
        {"gates": gates, "publish": publish}[a.command](a.data)


if __name__ == "__main__":
    main()
