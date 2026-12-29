"""Raw files -> one row per plant and hour."""
import csv
import datetime as dt
import glob
import gzip
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd

from ..config import RAW, TZ, ZONES
from .fetch import BUSBARS

OVERRIDES = json.loads((Path(__file__).resolve().parent.parent / "overrides.json").read_text())


def irradiance_cell(lat, lon):
    return round(round(lat * 20) / 20, 2), round(round(lon * 20) / 20, 2)


def weather_cell(lat, lon):
    return round(lat * 2) / 2, round(lon / 0.625) * 0.625


def key(name):
    """Name without accents, punctuation or type words, so that the four sources can be matched."""
    s = unicodedata.normalize("NFKD", name.upper()).encode("ascii", "ignore").decode()
    s = re.sub(r"(-U\d+)?_SOLAR$", "", s).replace("-", " ").replace("_", " ")
    s = re.sub(r"\b(PMGD|PMG|PFV|SOLAR|FV)\b", " ", s)
    return re.sub(r"SOLAR(?=NORTE)|[^A-Z0-9]", "", s)


def number(s):
    return float((s or "0").replace(".", "").replace(",", "."))


def position(c):
    """(latitude, longitude) of a plant. overrides.json replaces a few that the catalogue has wrong or does not have; null: unknown."""
    return OVERRIDES["position"].get(str(c["id"]), (c["latitud"], c["longitud"])) or (None, None)


@lru_cache
def solar_plants(located=True):
    """Solar plants in operation. Those without a usable position cannot be estimated: located=False lists them."""
    d = json.loads((RAW / "plants.json").read_text())
    rows = [{"plant_id": c["id"], "name": c["nombre"], "region": c["region_nombre"], "commune": c["comuna_nombre"],
             "lat": position(c)[0], "lon": position(c)[1], "net_capacity_mw": c["potencia_maxima"],
             "owner": c["propietario_nombre"]}
            for c in d if c["tipo_central_nombre"] == "Solares" and c.get("region_nombre")
            and bool(position(c)[0]) == located and c["estado"] == "EN_OPERACION" and str(c["id"]) not in OVERRIDES["excluded"]]
    d = pd.DataFrame(rows).sort_values("plant_id").reset_index(drop=True)
    d["zone"] = d.region.map({r: z for z, regions in ZONES.items() for r in regions})
    return d


def read_generation(path):
    """{series name: {date: 24 values}} for solar series."""
    out = {}
    with open(path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["Tipo"] == "Solar":
                name = r["Llave"].removesuffix(" [EN_REVISION]")       # some files repeat a row: the last one stays
                out.setdefault(name, {})[r["Fecha"][:10]] = [number(r[f"Hora {h}"]) for h in range(1, 25)]
    for old, name in OVERRIDES["generation_alias"].items():             # renamed during a month: both parts are added
        for day, v in out.pop(old, {}).items():
            days = out.setdefault(name, {})
            days[day] = [x + y for x, y in zip(days[day], v)] if day in days else v
    return out


def registry_name(name):
    """Registry spelling of a plant. A few plants were renamed between workbooks."""
    k = key(name)
    return OVERRIDES["registry_alias"].get(k, k)


def read_registry(path):
    """{normalised registry name: {date: 24 values}}. Spelling changes between months; some months also repeat a date in
    an extra, empty block, so the maximum is kept."""
    out, day, col = {}, None, None
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = next(s for s in wb.sheetnames if re.search("DiarioHorario.*Solar", s))
    for row in wb[sheet].iter_rows(values_only=True):
        for x in row:
            if isinstance(x, dt.datetime):
                day = x.date().isoformat()
        if "Central/Hora" in row:
            col = next(j for j, x in enumerate(row) if x == 1)
        name = next((x for x in row if isinstance(x, str) and x.startswith("PFV")), None)
        if name and day and col is not None:
            v = [x if isinstance(x, (int, float)) else 0.0 for x in row[col:col + 24]]
            v += [0.0] * (24 - len(v))
            k = registry_name(name)
            old = out.setdefault(k, {}).get(day)
            out[k][day] = v if old is None else list(np.maximum(old, v))
    return out


def read_forecast(path):
    return json.loads(gzip.decompress(Path(path).read_bytes()))


def programme_names():
    """plant_id -> (programme key, configuration, busbar), from any downloaded day-ahead programme."""
    out = {}
    for f in sorted(glob.glob(str(RAW / "forecast" / "*.json.gz"))):
        for pid, llave, conf, bar, *_ in read_forecast(f):
            if conf:
                out.setdefault(pid, (llave, conf, bar))
    return out


def link_names(plants, generation, registry_keys, programme):
    """Match catalogue ids with generation and registry names. Raises if a plant has no generation series."""
    gen = {}
    for n in generation:
        gen.setdefault(key(n), []).append(n)
    out = []
    for p in plants.itertuples():
        llave, conf, bar = programme.get(p.plant_id, ("", "", None))
        ks = [key(p.name), key(llave), key(conf)]
        fixed = OVERRIDES["generation_name"].get(str(p.plant_id))
        series = [fixed] if fixed else sorted({n for k in ks for n in gen.get(k, [])})
        if len(series) > 1:
            raise ValueError(f"{p.name}: ambiguous generation series {series}")
        fixed = OVERRIDES["registry_key"]
        reg = fixed[str(p.plant_id)] if str(p.plant_id) in fixed else next((k for k in ks if k in registry_keys), None)
        if reg not in registry_keys:
            reg = None
        # The programme moves some plants to another busbar during the period: these keep the one of the published series
        bar = OVERRIDES["busbar"].get(str(p.plant_id), bar)
        out.append((series[0] if series else None, reg, bar))
    out = pd.DataFrame(out, columns=["generation_name", "registry_key", "busbar"], index=plants.index)
    for c in ("generation_name", "registry_key"):
        twice = out[c].dropna()[out[c].dropna().duplicated(keep=False)]
        if len(twice):
            raise ValueError(f"two plants share one {c}: {plants.name[twice.index].tolist()} -> {twice.unique().tolist()}")
    return out


def interval_end_utc(days):
    """UTC end of hours 1..24 of each local day. The offset is the one in force at noon, as the source has 24 rows
    even on clock-change days."""
    noon = pd.DatetimeIndex(days) + pd.to_timedelta(12, unit="h")
    offset = pd.DatetimeIndex(noon).tz_localize(TZ).tz_convert("UTC").tz_localize(None) - noon
    return np.concatenate([(d + o + pd.to_timedelta(np.arange(1, 25), unit="h")).values
                           for d, o in zip(pd.DatetimeIndex(days), offset)])


def load_irradiance(cell, months):
    parts = []
    for m in months:
        d = pd.DataFrame(json.loads((RAW / "irradiance" / m / f"{cell[0]:.2f}_{cell[1]:.2f}.json").read_text()))
        parts.append(d.set_index(pd.to_datetime(d.pop("time"))).set_axis(["ghi", "dni", "dhi"], axis=1))
    d = pd.concat(parts)
    return d[~d.index.duplicated()].sort_index()


def load_weather(cell, months):
    parts = []
    for m in months:
        d = pd.DataFrame(json.loads((RAW / "weather" / m / f"{cell[0]:.2f}_{cell[1]:.3f}.json").read_text()))
        d.index = pd.to_datetime(d.index, format="%Y%m%d%H") + pd.to_timedelta(1, unit="h")
        parts.append(d[["T2M", "WS10M"]].replace(-999, np.nan))
    d = pd.concat(parts)
    return d[~d.index.duplicated()].sort_index()


@lru_cache(maxsize=64)
def load_price(busbar, months):
    """Hourly mean of the 15-minute marginal cost, indexed by (date, hour 1-24)."""
    code = BUSBARS.get(busbar, busbar)
    rows = []
    for m in months:
        f = RAW / "marginal_cost" / m / f"{code}.json.gz"
        if f.exists():
            rows += json.loads(gzip.decompress(f.read_bytes()))
    d = pd.DataFrame(rows, columns=["date", "h", "min", "price"])
    d["h"] += 1
    return d.groupby(["date", "h"]).price.mean()


def load_forecast(months):
    """Day-ahead availability (MW) by (plant_id, date, hour 1-24)."""
    rows = []
    for m in months:
        for f in sorted(glob.glob(str(RAW / "forecast" / f"{m}-*.json.gz"))):
            rows += [(r[0], r[4][:10], int(r[4][11:13]) + 1, r[5]) for r in read_forecast(f)]
    d = pd.DataFrame(rows, columns=["plant_id", "date", "h", "forecast_mwh"])
    return d.drop_duplicates(["plant_id", "date", "h"]).set_index(["plant_id", "date", "h"]).forecast_mwh
