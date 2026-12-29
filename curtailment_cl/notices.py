"""Notices of the plants to the Coordinador, hour by hour: works that disconnect the plant, and limitations of its power.

A label next to the finished estimate, never an input: a notice says that something was declared for that hour, not that it caused a
difference. Most stay as "pendiente" for ever, so that status counts. Drafts and cancelled ones do not."""
import gzip
import json

import numpy as np
import pandas as pd

from .config import NOTICE_MONTHS, RAW
from .ingest.parse import key, registry_name

COLUMNS = ["work_notice", "limit_notice", "limit_notice_mw"]
LEFT_OUT = ("borrador", "anulado")
KEYS = ["plant_id", "date", "hour"]


def read(kind, month):
    """Notices created up to that month that can still be in force."""
    rows = []
    for m in pd.period_range(end=month, periods=NOTICE_MONTHS, freq="M"):
        f = RAW / "notices" / f"{kind}_{m}.json.gz"
        if f.exists():
            rows += json.loads(gzip.decompress(f.read_bytes()))
    return rows


def intervals(rows, plants, start, end):
    """(plant_id, from, to, MW stated). An estimated end counts until the real one is written down; without any end, one day."""
    ids = {key(n): i for n, i in zip(plants.name, plants.plant_id)} | {k: i for k, i in zip(plants.registry_key, plants.plant_id) if isinstance(k, str)}
    known, out = set(plants.plant_id), []
    last = {r["id"]: r for r in sorted(rows, key=lambda r: r["modified"] or "")}      # a notice can come again, corrected
    for r in last.values():
        name = (r["instalacion_nombre"] or "").split("[")[0]
        i = int(r["id_central"]) if str(r.get("id_central") or "").isdigit() else None
        i = i if i in known else ids.get(registry_name(name), ids.get(key(name)))
        a, b = (pd.to_datetime(next((r[c] for c in cols if r.get(c)), None), errors="coerce") for cols in (start, end))
        if i is None or r["status"] in LEFT_OUT or pd.isna(a):
            continue
        b = a + pd.Timedelta("1D") if pd.isna(b) else b
        if b > a:
            mw = pd.to_numeric(r.get("potencia"), errors="coerce")
            out.append((i, a, b, np.nan if pd.isna(mw) else float(mw)))
    return out


def shares(found, month):
    """{(plant, day, hour 1-24): (share of the hour covered, lowest MW stated)}. Overlapping notices do not add up."""
    first, last = pd.Timestamp(f"{month}-01"), pd.Timestamp(f"{month}-01") + pd.offsets.MonthBegin(1)
    n = int((last - first) / pd.Timedelta("1min"))
    rows = []
    for i, g in pd.DataFrame(found, columns=["i", "a", "b", "mw"]).groupby("i"):
        on, low = np.zeros(n, bool), np.full(n, np.nan)
        for a, b, mw in g[["a", "b", "mw"]].itertuples(index=False):
            s = slice(max(int((a - first) / pd.Timedelta("1min")), 0), max(int((b - first) / pd.Timedelta("1min")), 0))
            on[s], low[s] = True, np.fmin(low[s], mw)
        share = on.reshape(-1, 60).mean(axis=1)
        at = np.flatnonzero(share)
        mw = pd.DataFrame(low.reshape(-1, 60)).min(axis=1).values
        day = first + pd.to_timedelta(at // 24, unit="D")
        rows.append(pd.DataFrame({"plant_id": i, "date": day.strftime("%Y-%m-%d"), "hour": at % 24 + 1, "share": share[at], "mw": mw[at]}))
    return pd.concat(rows, ignore_index=True) if rows else pd.DataFrame(columns=[*KEYS, "share", "mw"])


def add(hourly, plants, months):
    """`work_notice` and `limit_notice`: share of the hour. `limit_notice_mw`: MW as the plant wrote them, mostly what it could still
    deliver and at times what it had lost."""
    works, limits = [], []
    for m in months:
        works.append(shares(intervals([r for r in read("works", m) if r["tipo_solicitud"] == "desconexion"], plants, ("fecha_inicio",), ("fecha_fin",)), m))
        limits.append(shares(intervals(read("limits", m), plants, ("fecha_perturbacion",), ("fecha_efectiva_retorno", "fecha_retorno_estimada")), m))
    works, limits = (pd.concat(x, ignore_index=True).astype({"plant_id": hourly.plant_id.dtype, "hour": hourly.hour.dtype, "share": float, "mw": float}) for x in (works, limits))
    works = works.drop(columns="mw").rename(columns={"share": "work_notice"})
    limits = limits.rename(columns={"share": "limit_notice", "mw": "limit_notice_mw"})
    out = hourly.merge(works, on=KEYS, how="left", validate="many_to_one").merge(limits, on=KEYS, how="left", validate="many_to_one")
    return out.fillna({"work_notice": 0.0, "limit_notice": 0.0})
