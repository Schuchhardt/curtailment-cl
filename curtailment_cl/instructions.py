"""Dispatch instructions of the Coordinador, hour by hour. An independent official source: it never enters the estimate.

Each instruction to a solar plant states the power ordered and the power available at that moment ("P. Disp.", mostly from the
plant's telemetry, SITR). An order holds until the next one to the same plant, for ORDER_TTL minutes at most."""

import numpy as np
import pandas as pd

from .config import ORDER_BELOW, ORDER_MARGIN_MW, ORDER_TTL, RAW
from .ingest.parse import registry_name

COLUMNS = ["ordered_mw", "stated_available_mw", "limited_share", "order_zone"]


def cause(zone):
    """Class of the reason that the Coordinador states with the order (field `zona_desaclope`)."""
    z = zone.fillna("")
    return pd.Series(np.select([z.str.startswith("Prorrata Generalizada"), z.str.match("LT |S/E "), z.str.startswith("Consigna M"), z != ""],
                               ["system", "line", "security", "other"], "none"), zone.index)


def read(month):
    """Orders to solar plants with the available power they state. Storage units (SAE) are left out."""
    files = sorted((RAW / "instructions" / month).glob("*.csv.gz"))
    if not files:
        return None
    x = pd.concat([pd.read_csv(f, dtype=str) for f in files], ignore_index=True)
    x = x[x.central.fillna("").str.contains("PFV|SOLAR|PMGD") & ~x.central.fillna("").str.contains("SAE")]
    found = x.motivo.fillna("").str.extract(r"P\. ?Disp\. ?= ?([\d.,]+) ?MW; origen: ?([A-Za-zó. ]+)")
    out = pd.DataFrame({"key": x.central.map(registry_name), "date": x.fecha.str[:10], "minute": x.hora.str[:2].astype(int) * 60 + x.hora.str[3:5].astype(int),
                        "id": x.id_instruccion.astype(int), "ordered": pd.to_numeric(x.despacho, errors="coerce"),
                        "available": pd.to_numeric(found[0].str.replace(",", ".").str.strip("."), errors="coerce"),
                        "level": x.consigna, "zone": x.zona_desaclope.fillna("").str.strip()})
    return out.sort_values(["key", "date", "minute", "id"]).drop_duplicates(["key", "date", "minute"], keep="last")


def hourly(orders):
    """One row per plant key, day and hour (1-24, hour ending): mean ordered and available power, share of the hour under a limit.
    Empty when no order is in force for at least half of the hour. The state does not carry over midnight."""
    rows = []
    for (k, day), g in orders.groupby(["key", "date"]):
        i = np.searchsorted(g.minute.values, np.arange(1440), side="right") - 1
        ok = (i >= 0) & (np.arange(1440) - g.minute.values[i] < ORDER_TTL)
        a = g.available.ffill().values[i]          # an order without stated availability keeps the last one stated
        o = g.ordered.values[i]
        o = np.where((g.level.values[i] == "PC") & np.isnan(o), a, o)
        limit = (o < ORDER_BELOW * a) & (o < a - ORDER_MARGIN_MW)
        known = ok & ~np.isnan(a) & ~np.isnan(o)
        v = np.vstack([np.where(known, z, np.nan) for z in (o, a, limit)]).reshape(3, 24, 60)
        with np.errstate(invalid="ignore"):
            m = np.where(np.isnan(v).sum(2) <= 30, np.nansum(v, 2) / np.maximum((~np.isnan(v)).sum(2), 1), np.nan)
        # The reason in force for most of the hour, whether or not the order limits
        code, names = pd.factorize(g.zone.values)
        zone = [names[np.bincount(z[z >= 0]).argmax()] if (z >= 0).sum() >= 30 else "" for z in np.where(ok, code[i], -1).reshape(24, 60)]
        rows.append(pd.DataFrame({"key": k, "date": day, "hour": np.arange(1, 25), **dict(zip(COLUMNS, [*m, zone]))}))
    return pd.concat(rows, ignore_index=True)


def load(month):
    orders = read(month)
    return None if orders is None or orders.empty else hourly(orders)
