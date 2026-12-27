"""Metered flow of the Nueva Pan de Azúcar - Polpaico line on sample days, by the reason stated with the orders of the hour.

    SIP_USER_KEY=... uv run python tools/check_line_flows.py      # writes data/flows.json; about 15 minutes, cached in data/raw/flows

The sample is drawn once, with a fixed seed: 20 days when most midday orders to solar plants name this line and 20 when nearly
all name a system-wide surplus. It describes those days; it is not an estimate for the whole period.
"""
import gzip
import json
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd

from curtailment_cl import dataset
from curtailment_cl.config import RAW
from curtailment_cl.ingest.cen import CenClient
from curtailment_cl.instructions import cause

LINE = "Nueva Pan de Azúcar - Polpaico"
METERS = ["POLPAICO_500_K3_ITC", "POLPAICO_500_K4_ITC"]      # one for each circuit, at the southern end; positive is southward
FULL, OUT = 1200, 20                                         # MW


def reasons(h):
    """The most frequent reason in each hour from 9:00 to 18:00."""
    h = h[h.hour.between(10, 18) & h.order_zone.notna()]
    c = pd.Series(np.where(h.order_zone.str.contains(LINE, regex=False), "line", np.where(cause(h.order_zone) == "system", "system", "other")), h.index)
    return h.assign(reason=c)


def sample(h, n=20):
    share = pd.crosstab(h.date, h.reason, normalize="index")
    rng = np.random.default_rng(0)
    line, system = share.index[share.line > 0.6], share.index[share.system > 0.9]
    return sorted(rng.choice(line, n, replace=False)), sorted(rng.choice(system, n, replace=False))


def flows(client, day):
    f = RAW / "flows" / f"{day}.json.gz"
    if not f.exists():
        rows = client.rows("potencia-transitada/v4/findByDate", first=1, size=5000, startDate=day, endDate=day)
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(gzip.compress(json.dumps([r for r in rows if r["punto_medida"] in METERS]).encode()))
    return json.loads(gzip.decompress(f.read_bytes()))


def main():
    h = reasons(dataset.read()[0])
    days, client = sample(h), CenClient()
    with ThreadPoolExecutor(3) as pool:
        rows = [r for x in pool.map(lambda d: flows(client, d), days[0] + days[1]) for r in x]
    x = pd.DataFrame(rows)
    x["hour"] = x.hora.astype(int) + 1
    x = x.drop_duplicates(["fecha", "hour", "punto_medida"]).pivot(index=["fecha", "hour"], columns="punto_medida", values="potencia_mwh").dropna()
    x = x.rename_axis(["date", "hour"]).join(h.groupby(["date", "hour"]).reason.agg(lambda v: v.value_counts().index[0]), how="inner")
    total, out = x[METERS].sum(axis=1), x[METERS].abs().min(axis=1) < OUT
    line, system = x.reason == "line", x.reason == "system"
    dataset.write_json("flows.json", {
        "line": LINE, "days": int(x.index.get_level_values(0).nunique()),
        "line_hours": int(line.sum()), "line_days": int(x[line].index.get_level_values(0).nunique()),
        "full_hours": int((line & (total > FULL)).sum()), "full_median_mw": round(float(total[line & (total > FULL)].median())),
        "one_circuit_out_hours": int((line & out).sum()), "one_circuit_out_median_mw": round(float(total[line & out].median())),
        "system_hours": int(system.sum()), "system_median_mw": round(float(total[system].median()))})


if __name__ == "__main__":
    main()
