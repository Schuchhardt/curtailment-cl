"""Build the files of a GitHub release from the dataset in data/.

    python -m curtailment_cl.release --version v1.0 [--data data] [--out dist]
    python -m curtailment_cl.release --next "v1.0 v1.1"      prints v1.2

Failed gates do not block a release, they are printed in its notes. An incomplete dataset does block it.
"""
import argparse
import gzip
import hashlib
import json
import re
import shutil
import tarfile
from pathlib import Path

import duckdb

from . import december
from .config import OUT, ROOT, TEST_MONTH
from .export import DEST, clean

SITE = "site-data.tar.gz"       # what vertimiento.cl shows: web/data.json names the release that has it
URL = "https://github.com/Schuchhardt/vertimiento-cl/releases/download"
GATES = ("gate1", "gate2", "gate3", "gate4")
WHAT = {"gate1": "Estimate against generation in unrestricted hours", "gate2": "Physical against empirical estimator, clear hours",
        "gate3": "Physical estimate against the registry, hours with an entry", "gate4": "Placebo: gap in small plants outside the registry"}


def next_version(tags):
    """Highest vX.Y among the tags, minor + 1."""
    known = [tuple(map(int, m.groups())) for t in tags if (m := re.fullmatch(r"v(\d+)\.(\d+)", t))]
    major, minor = max(known, default=(1, -1))
    return f"v{major}.{minor + 1}"


def notes(version, first, last, rows, plants, gates):
    passed = all(gates[g]["pass"] for g in GATES)
    lines = [f"# curtailment-cl {version}", "",
             (f"Hourly estimate of available solar energy, {plants} plants in Chile, {first} to {last} "
              f"(local dates), {rows:,} plant-hours."), "", "| Gate | What it checks | Result |", "|---|---|---|"]
    lines += [f"| {g[-1]} | {WHAT[g]} | {'pass' if gates[g]['pass'] else 'FAIL'} |" for g in GATES]
    lines += ["", "All four gates pass on this dataset." if passed else
              "**Not all gates pass.** The difference between available and injected energy must not be read as curtailment: "
              "it is a measurement gap that still includes model error.",
              "", ("Always use `available_mwh` with its band (`available_low_mwh`, `available_high_mwh`). "
                   "`time_utc` is the end of the hour. Check the files with `sha256sum -c SHA256SUMS`."), "",
              ("Sources: Coordinador Electrico Nacional (generation, registry, marginal cost, day-ahead programme, dispatch instructions, notices of works and limitations), "
               "Open-Meteo satellite radiation, NASA POWER."), ""]
    return "\n".join(lines)


def pack(folder, target):
    """The same files give the same bytes."""
    with open(target, "wb") as f, gzip.GzipFile("", "wb", 9, f, mtime=0) as z, tarfile.open(fileobj=z, mode="w") as t:
        for x in sorted(folder.rglob("*.json")):
            info = tarfile.TarInfo(f"data/{x.relative_to(folder).as_posix()}")
            info.size, info.mode = x.stat().st_size, 0o644
            with x.open("rb") as g:
                t.addfile(info, g)


def point(version, dist, target=ROOT / "web" / "data.json"):
    """Make the site show the figures of this release."""
    sha = hashlib.sha256((Path(dist) / SITE).read_bytes()).hexdigest()
    target.write_text(json.dumps({"release": version, "url": f"{URL}/{version}/{SITE}", "sha256": sha}, indent=1) + "\n")


def build(version, data=OUT, out=ROOT / "dist", site=None):
    if not re.fullmatch(r"v\d+\.\d+", version):
        raise SystemExit(f"version must look like v1.0, not {version}")
    data, out = Path(data), Path(out)
    small = ["prices.parquet", "plants.parquet", "plants.csv", "gates.json", "findings.json", "siting.json"]
    absent = [n for n in small if not (data / n).exists()]
    if absent:
        raise SystemExit(f"dataset incomplete, missing {absent}")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    base = out / f"curtailment-cl-{version}"
    db = duckdb.connect()
    db.execute(f"create view h as select * from read_parquet('{data}/hourly/*.parquet', union_by_name=true)")
    months = [m for m, in db.execute("select distinct date[:7] from h order by 1").fetchall()]
    first, last, rows, plants = db.execute("select min(date), max(date), count(*), count(distinct plant_id) from h").fetchone()
    a, b = (int(m[:4]) * 12 + int(m[5:]) for m in (months[0], months[-1]))
    if len(months) != b - a + 1:
        raise SystemExit(f"dataset has a hole between {months[0]} and {months[-1]}: {months}")
    if months[-1] == TEST_MONTH:        # only this build: a later one calibrates that month with the ones after it
        small.append("december.json")
        if not (data / "december.json").exists():
            raise SystemExit("dataset incomplete, missing december.json: run `curtailment gates`")
    gates, findings = (json.loads((data / n).read_text()) for n in ("gates.json", "findings.json"))
    judged = {max(gates["gate3"]["months"]), findings["period"][1][:7]}
    if judged != {months[-1]}:
        raise SystemExit(f"gates.json or findings.json are from another build: they end in {judged}, the data in {months[-1]}")
    if site:
        shown = json.loads((site / "overview.json").read_text()) if (site / "overview.json").exists() else {}
        if (shown.get("period"), shown.get("gates")) != (findings["period"], clean(gates)):
            raise SystemExit(f"{site} was made from other data: run `python -m curtailment_cl.export`")
        pack(site, out / SITE)
    # Sorted by plant, so that a reader of one plant over HTTP touches few row groups
    query = "(select * from h order by plant_id, time_utc)"
    db.execute(f"copy {query} to '{base}.parquet' (format parquet, compression zstd, row_group_size 50000)")
    db.execute(f"copy {query} to '{base}.csv.gz' (format csv, header, compression gzip)")
    for n in small:
        shutil.copy(data / n, out / n)
    files = sorted(out.iterdir())
    (out / "SHA256SUMS").write_text("".join(f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}\n" for f in files))
    # Beside the folder, not inside: everything inside is uploaded as an asset
    text = notes(version, first, last, rows, plants, gates)
    if "december.json" in small:
        text += "\n".join(december.notes(json.loads((data / "december.json").read_text())))
    out.with_name(out.name + "-notes.md").write_text(text)
    return files


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--version")
    p.add_argument("--next", metavar="TAGS", help="existing tags, separated by spaces")
    p.add_argument("--point-site", metavar="VERSION", help="write web/data.json for the release in --out")
    p.add_argument("--data", type=Path, default=OUT)
    p.add_argument("--out", type=Path, default=ROOT / "dist")
    a = p.parse_args(argv)
    if a.next is not None:
        print(next_version(a.next.split()))
    elif a.point_site:
        point(a.point_site, a.out)
    elif a.version:
        for f in build(a.version, a.data, a.out, DEST):
            print(f"{f.stat().st_size / 1e6:8.2f} MB  {f.name}")
    else:
        p.error("give --version or --next")


if __name__ == "__main__":
    main()
