"""Cut a small frozen sample of the dataset for the tests: few plants, every month, same layout as data/.

    uv run python tools/freeze_fixture.py [--source data] [--out fixtures] [--max-mb 6]

Writes hourly/YYYY-MM.parquet, plants.parquet, plants.csv and expected.json (what the gates say on the sample).
The sample is for testing the code. Injected energy and registry in it are made up: its gate results say nothing about the project.
"""
import argparse
import shutil
from pathlib import Path

import numpy as np
import pandas as pd

from curtailment_cl import dataset, gates
from curtailment_cl.config import OUT, ROOT
from curtailment_cl.ingest.fetch import BUSBARS

BOOTSTRAP = 40  # gate 4 resamples; fewer than the published run, so that the tests stay fast
SHARE = {"registry": 0.5, "small": 0.35, "storage": 0.15}


def choose(h, plants, n):
    """n plants, the same ones every time: each group sorted by capacity and sampled at even steps.
    Only plants present in the largest number of months."""
    months = h.groupby("plant_id").date.agg(lambda s: s.str[:7].nunique())
    p = plants[plants.plant_id.isin(months.index[months == months.max()])]
    p = p.sort_values(["observed_capacity_mw", "plant_id"])
    groups = {"registry": p[p.in_registry & ~p.storage_coupled], "small": p[~p.in_registry & ~p.storage_coupled],
              "storage": p[p.storage_coupled]}
    ids = []
    for name, g in groups.items():
        k = min(max(round(n * SHARE[name]), 1), len(g))
        steps = np.floor((np.arange(k) + 0.5) * len(g) / max(k, 1)).astype(int)
        ids += [int(i) for i in g.plant_id.iloc[steps]]
    return sorted(ids)


def synthetic(h, plants, seed=0):
    """The sample tests code and is public, so it holds no result about a real plant. Sun, prices, hour classes and the estimate
    are real, the last one times a random factor per plant. Injected energy, registry, forecast, envelope and orders are made up."""
    rng = np.random.default_rng(seed)
    ids = {old: new for new, old in enumerate(plants.plant_id, 1)}
    p = plants.copy()
    factor = dict(zip(p.plant_id, rng.uniform(0.6, 1.5, len(p))))
    f, cap = h.plant_id.map(factor).values, h.plant_id.map(p.set_index("plant_id").observed_capacity_mw).values * h.plant_id.map(factor).values
    h = h.copy()
    for c in ("available_mwh", "available_low_mwh", "available_high_mwh"):
        h[c] = h[c] * f
    day = pd.Series(rng.uniform(0.2, 0.8, h.date.nunique()), sorted(h.date.unique()))[h.date].values   # how much is let through
    known = h.available_mwh.fillna(0).values
    listed = h.plant_id.map(p.set_index("plant_id").in_registry).values
    limited = (h.status == "registry").values | ((h.status == "zero_price").values & listed & (rng.random(len(h)) < 0.4))
    out = known * np.select([h.status == "outage", h.status == "reduced", limited], [0, 0.5, day], 1.0)
    noise = rng.normal(0, 0.04, (3, len(h))) * cap * (known > 0.02 * cap)
    h["injected_mwh"] = np.clip(out + np.where(h.status == "outage", 0, noise[0]), 0, cap)
    forecast = np.clip(known + noise[1], 0, cap)
    entry = np.maximum(forecast - h.injected_mwh, 0.1)
    h["registry_mwh"] = np.where(h.status == "registry", entry, np.where(listed, 0.0, np.nan))
    h["forecast_mwh"] = np.where(h.forecast_mwh.notna(), forecast, np.nan)
    h["envelope_mwh"] = np.clip(known * 1.05 + noise[2], 0, cap)
    h["model_envelope_mwh"] = known * 1.05
    has = h.ordered_mw.notna()
    h["ordered_mw"], h["stated_available_mw"] = np.where(has, h.injected_mwh, np.nan), np.where(has, known, np.nan)
    h["limited_share"] = np.where(has, limited.astype(float), np.nan)
    h["order_zone"] = np.where(has & limited, np.where(h.south_price_usd_mwh > 10, "LT 500 kV Sample - Line", "Prorrata Generalizada"), None)
    size = ["observed_capacity_mw", "net_capacity_mw", "band_low_mwh", "band_high_mwh"]
    p[size] = p[size].mul(p.plant_id.map(factor), axis=0)
    # Ratios that do not change with the factor would give the plant away
    p["net_capacity_mw"] = p.observed_capacity_mw * rng.uniform(1.0, 1.15, len(p))
    p["effective_dc_ac"] = rng.uniform(1.0, 1.4, len(p))
    p["shift_minutes"] = 0.0
    p["capacity_understated"], p["comparable"] = False, ~p.storage_coupled
    p["plant_id"] = p.plant_id.map(ids)
    p["name"] = [f"Plant {i}" for i in p.plant_id]
    p[["lat", "lon"]] = p[["lat", "lon"]].round(1)
    bars = list(BUSBARS.items())
    p["busbar"], p["busbar_code"] = zip(*[bars[(6 + i) % len(bars)] for i in range(len(p))])
    p[["commune", "owner"]] = "Sample"
    p[["generation_name", "registry_key"]] = None
    h = h.assign(plant_id=h.plant_id.map(ids))
    e = ((h.available_mwh - h.injected_mwh) / cap * 100)[(h.status == "unrestricted") & h.available_mwh.notna()]
    by = e.groupby(h.plant_id)
    p = p.set_index("plant_id").assign(rmse=by.agg(lambda v: (v**2).mean() ** 0.5), mae=by.agg(lambda v: v.abs().mean()), bias=by.mean())
    return h, p.reset_index()


def freeze(source=OUT, out=ROOT / "fixtures", max_mb=6):
    h, plants = dataset.read(source)
    n = min(40, len(plants))
    while True:
        ids = choose(h, plants, n)
        shutil.rmtree(out / "hourly", ignore_errors=True)
        dataset.write(*synthetic(h[h.plant_id.isin(ids)], plants[plants.plant_id.isin(ids)]), out)
        size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
        if size <= max_mb:
            break
        if n <= 3:
            raise SystemExit(f"cannot fit under {max_mb} MB: {len(ids)} plants take {size:.1f} MB")
        n = max(3, min(n - 1, int(n * max_mb / size)))
    sample = dataset.read(out)  # as stored, which is what the tests read
    dataset.write_json("expected.json", {"plant_ids": sorted(int(i) for i in sample[1].plant_id), "rows": len(sample[0]),
                                         "months": sorted(sample[0].date.str[:7].unique()), "bootstrap": BOOTSTRAP,
                                         "gates": gates.run(*sample, n=BOOTSTRAP)}, out)
    print(f"{len(ids)} plants, {len(sample[0]):,} rows, {size:.2f} MB in {out}")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--source", type=Path, default=OUT)
    a.add_argument("--out", type=Path, default=ROOT / "fixtures")
    a.add_argument("--max-mb", type=float, default=6)
    freeze(**vars(a.parse_args()))
