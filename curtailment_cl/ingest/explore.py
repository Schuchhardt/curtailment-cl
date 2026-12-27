"""Fetch any catalogued CEN resource as CSV or JSON.

python -m curtailment_cl.ingest.explore --list [text]
python -m curtailment_cl.ingest.explore demanda-neta startDate=2026-12-10 endDate=2026-12-10
python -m curtailment_cl.ingest.explore operacion:mantenimiento-mayor --max-rows 50 --json -o maintenance.json
"""
import argparse
import csv
import json
import sys
from pathlib import Path

from .cen import HOSTS, CenClient, CenError

CATALOGUE = Path(__file__).with_name("catalogue.json")


def load():
    return json.loads(CATALOGUE.read_text(encoding="utf-8"))["resources"]


def find(name, resources):
    """A resource by id ("sip:demanda-neta/v4/findByDate") or by any part of it that names a single one."""
    exact = [r for r in resources if name in (r["id"], r["id"].split(":", 1)[1])]
    if exact:
        return exact[0]
    service, _, text = name.rpartition(":")
    hits = [r for r in resources if text in r["path"] and service in ("", r["service"])
            and ("slices" in text or "/slices" not in r["path"])]
    whole = [r for r in hits if text in r["path"].strip("/").split("/")]
    for group in (whole, hits):   # prefer a full path segment, then those seen working
        for g in (group, [r for r in group if r["status"] == "works"]):
            if len(g) == 1:
                return g[0]
    raise SystemExit(f"{name}: " + ("not in the catalogue, see --list" if not hits else
                                    "matches several, use one of\n  " + "\n  ".join(r["id"] for r in hits[:20])))


def fetch(resource, params, max_rows=None, client=None):
    """List of rows. Path parameters such as {id} are taken from params."""
    if resource["service"] not in HOSTS or resource["method"] != "GET":
        raise SystemExit(f"{resource['id']}: not available through this client ({resource['status']})")
    missing = [p for p in resource["required"] if p not in params and p != "page"]
    if missing:
        raise SystemExit(f"{resource['id']} needs {', '.join(missing)}. Example: {json.dumps(resource['example'])}")
    path, params = resource["path"], dict(params)
    for k in [k for k in params if "{" + k + "}" in path]:
        path = path.replace("{" + k + "}", str(params.pop(k)))
    size_param = resource["size_param"]
    size = int(params.pop(size_param)) if size_param in params else resource["page_size"]
    if size and max_rows:
        size = min(size, max_rows)
    client = client or CenClient(resource["service"], attempts=4)
    return list(client.rows(path, paging=resource["paging"], first=resource["first_page"], size_param=size_param,
                            size=size, max_rows=max_rows, **params))


def write(rows, out, as_json=False):
    if as_json:
        json.dump(rows, out, ensure_ascii=False, indent=1)
        out.write("\n")
        return
    rows = [r if isinstance(r, dict) else {"value": r} for r in rows]
    w = csv.DictWriter(out, list(dict.fromkeys(k for r in rows for k in r)), lineterminator="\n")
    w.writeheader()
    for r in rows:
        w.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v for k, v in r.items()})


def main(argv=None):
    p = argparse.ArgumentParser(prog="python -m curtailment_cl.ingest.explore", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("resource", nargs="?", help="id or part of it")
    p.add_argument("params", nargs="*", metavar="param=value")
    p.add_argument("--list", action="store_true", help="list the catalogue, optionally only what contains RESOURCE")
    p.add_argument("--max-rows", type=int, default=1000, help="0 = everything (default 1000)")
    p.add_argument("--json", action="store_true", help="JSON instead of CSV")
    p.add_argument("-o", "--output", help="file (default: stdout)")
    a = p.parse_args(argv)
    resources = load()
    if a.list:
        for r in resources:
            if not a.resource or a.resource in r["id"] or a.resource == r["status"]:
                print(f"{r['status']:<16} {r['id']}  [{', '.join(r['required'])}]")
        return 0
    if not a.resource:
        p.error("give a resource or --list")
    if any("=" not in x for x in a.params):
        p.error("parameters are written param=value")
    resource = find(a.resource, resources)
    try:
        rows = fetch(resource, dict(x.split("=", 1) for x in a.params), a.max_rows or None)
    except CenError as e:
        print(f"{e}\ncatalogue: {resource['status']}. {resource['note']}", file=sys.stderr)
        return 1
    if a.output:
        with open(a.output, "w", encoding="utf-8", newline="") as f:
            write(rows, f, a.json)
    else:
        write(rows, sys.stdout, a.json)
    note = ", stopped at --max-rows" if a.max_rows and len(rows) >= a.max_rows else ""
    print(f"{len(rows)} rows from {resource['id']}{note}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
