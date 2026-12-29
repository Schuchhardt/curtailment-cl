"""Positions of the plants and outlines of the zones for the maps of the viewer: web/public/positions.json.

    uv run --with shapely tools/plant_positions.py

It is a file apart from web/public/data, so the maps need neither the hourly dataset nor a key. Positions are those the pipeline
uses: the public catalogue of the Coordinador corrected by overrides.json. Outlines: Natural Earth 1:10m, public domain.
`corrected` lists the plants moved away from the catalogue; `pending`, those whose published figures still use the old position. The
second list empties once the dataset is rebuilt, exported and packed, and this script runs again.
"""
import json
import urllib.request
from pathlib import Path

import shapely

from curtailment_cl.config import RAW, ZONES
from curtailment_cl.ingest.parse import position

ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = "https://api-infotecnica.coordinador.cl/v1/centrales/extended/"
OUTLINES = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson"
CODES = {"norte_grande": ("AP", "TA", "AN"), "norte_chico": ("AT", "CO"), "centro": ("VS", "RM", "LI", "ML"), "sur": ("NB", "BI", "AR", "LR")}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=120) as r:
        return json.loads(r.read())


def away(a, b):
    """More than about 100 m apart."""
    return max(abs(a[0] - b[0]), abs(a[1] - b[1])) > 0.001


def outline(shapes):
    """Mainland of a zone as [lon, lat] points, simplified to about 1.5 km."""
    whole = shapely.union_all([shapely.make_valid(shapely.from_geojson(json.dumps(g))).buffer(0.002) for g in shapes])
    land = max(getattr(whole, "geoms", [whole]), key=lambda p: p.area)
    return [[round(x, 3), round(y, 3)] for x, y in land.simplify(0.015).exterior.coords]


def main():
    local = RAW / "plants.json"      # not written here: a cached catalogue would change what the pipeline reads
    catalogue = {c["id"]: c for c in (json.loads(local.read_text()) if local.exists() else get(CATALOGUE))}
    plants = json.loads((ROOT / "web" / "public" / "data" / "plants.json").read_text())      # python -m curtailment_cl.export, or node web/data.mjs
    shapes = {f["properties"]["iso_3166_2"]: f["geometry"] for f in get(OUTLINES)["features"] if f["properties"]["iso_a2"] == "CL"}
    out = {z: {"outline": outline([shapes[f"CL-{c}"] for c in codes if f"CL-{c}" in shapes]), "plants": {}, "corrected": [], "pending": []} for z, codes in CODES.items()}
    zone_of = {r: z for z, regions in ZONES.items() for r in regions}
    for p in plants:
        c = catalogue.get(p["id"])
        lat, lon = position(c) if c else (None, None)
        if not lat:
            raise SystemExit(f"{p['id']} {p['name']}: no position in the catalogue")
        zone = out[zone_of[p["region"]]]
        zone["plants"][p["id"]] = [round(lat, 5), round(lon, 5)]
        listed = (c["latitud"], c["longitud"])
        if listed[0] and away(listed, (lat, lon)):
            zone["corrected"].append(p["id"])
        used = (p["lat"], p["lon"]) if "lat" in p else listed      # exports before December 2026 lack it: they used the catalogue
        if used[0] and away(used, (lat, lon)):
            zone["pending"].append(p["id"])
    for z, v in out.items():
        land = shapely.Polygon(v["outline"]).buffer(0.05)
        strays = [i for i, (a, b) in v["plants"].items() if not land.contains(shapely.Point(b, a))]
        print(f"{z}: {len(v['plants'])} plants, {len(v['outline'])} outline points, outside the zone: {strays or 'none'}, corrected: {v['corrected']}, pending: {v['pending']}")
    dest = ROOT / "web" / "public" / "positions.json"
    dest.write_text(json.dumps(out, separators=(",", ":")))
    print(f"{dest}: {dest.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
