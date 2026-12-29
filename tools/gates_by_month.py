"""The four gates on each month alone, as `december.judge` runs them. It tells what a single month can say, before December 2026 is seen.

    uv run python tools/gates_by_month.py curtailment-cl-v1.0.parquet plants.parquet      (files of a release; about 3 minutes)

The table in docs/DECEMBER_2026_PROTOCOL.md comes from release v1.0."""
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from functools import partial

import pandas as pd

from curtailment_cl import december, gates

COLUMNS = ["plant_id", "time_utc", "date", "hour", "status", "injected_mwh", "available_mwh", "envelope_mwh", "model_envelope_mwh",
           "registry_mwh", "price_usd_mwh", "ghi", "zenith", "T2M"]


def month(m, hourly, plants):
    warnings.filterwarnings("ignore")
    h = pd.read_parquet(hourly, columns=COLUMNS, filters=[("date", ">=", f"{m}-01"), ("date", "<=", f"{m}-31"), ("ghi", ">", 0)])
    h = h.astype({"date": object, "status": object})
    r = december.judge(gates.join(h, pd.read_parquet(plants)))
    return {"month": m, **{g: v["outcome"] for g, v in r.items()}, "bias_1": r["gate1"].get("fleet", {}).get("bias"),
            "bias_2": r["gate2"].get("fleet", {}).get("bias"), "ratio_3": r["gate3"].get("ratio"),
            **{g: r["gate4"][g].get("interval_90") for g in december.GROUPS}, "cells_registry": r["gate4"]["curtailable"]["cells"],
            "system": r["gate4"].get("r2_added_by_system"), "model": r["gate4"].get("r2_added_by_model")}


if __name__ == "__main__":
    dates = pd.read_parquet(sys.argv[1], columns=["date"]).date
    months = [str(p) for p in pd.period_range(dates.min()[:7], dates.max()[:7], freq="M")]
    with ProcessPoolExecutor(4) as pool:
        t = pd.DataFrame(pool.map(partial(month, hourly=sys.argv[1], plants=sys.argv[2]), months))
    print(t.to_string(index=False))
    names = ["gate1", "gate2", "gate3", "gate4"]
    print(t[names].apply(pd.Series.value_counts).fillna(0).astype(int).to_string())
    print("all four pass in", int((t[names] == "pass").all(axis=1).sum()), "of", len(t), "months")
