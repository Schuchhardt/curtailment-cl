"""Build the published dataset: one row per plant and hour, plus one row per plant."""
import json
import warnings
from concurrent.futures import ProcessPoolExecutor
from functools import partial

import numpy as np
import pandas as pd

from .config import DAY_GHI, MIN_TRAIN_HOURS, OUT, PRICE_FREE, PRICE_ZERO, RAW, REDUCED_DAYS, REDUCED_RATIO
from .ingest import parse
from .model.envelope import envelope, geometry
from .model.physics import MOUNTS, fit_scale, specific_power, sun_position

STATUS = ("night", "outage", "reduced", "registry", "unrestricted", "low_price", "zero_price", "no_price")


def classify(d):
    """Hour class. Order matters: a day without output is never counted as curtailment. A registry entry comes before
    a partial outage, because sustained curtailment also lowers the peak output."""
    day_total = d.groupby("date").injected_mwh.transform("sum")
    peak = d.groupby("date").agg(g=("injected_mwh", "max"), e=("available_mwh", "max"))
    peak.index = pd.to_datetime(peak.index)
    roll = peak.rolling(f"{REDUCED_DAYS}D", center=True, min_periods=1).max()
    reduced = d.date.map(dict(zip(roll.index.strftime("%Y-%m-%d"), roll.g < REDUCED_RATIO * roll.e)))
    v, p = d.registry_mwh.fillna(0), d.price_usd_mwh
    return np.select([d.ghi <= DAY_GHI, day_total <= 0, v > 0, reduced.astype(bool), p.isna(), p > PRICE_FREE, p > PRICE_ZERO],
                     ["night", "outage", "registry", "reduced", "no_price", "unrestricted", "low_price"], "zero_price")


def estimate(d, sun):
    """Leave-one-month-out estimates. The month being estimated never takes part in its own calibration.
    The registry only selects which hours are unrestricted; its values are not used."""
    units = {m: specific_power(d, sun, m) for m in MOUNTS}
    X, up = geometry(sun, d.index), sun.apparent_zenith < 90
    working = d.groupby("date").injected_mwh.transform("sum") > 0
    free = (d.ghi > DAY_GHI) & working & (d.registry_mwh.fillna(0) <= 0) & (d.price_usd_mwh > PRICE_FREE)
    month = d.date.str[:7]
    a, b, fits = pd.Series(np.nan, d.index), pd.Series(0.0, d.index), []
    for m in sorted(month.unique()):
        test, train = month == m, free & (month != m)
        cap = d.injected_mwh[month != m].quantile(0.999)
        if not cap > 0:
            continue
        if train.sum() >= MIN_TRAIN_HOURS:
            mount, k = fit_scale({x: u[train].values for x, u in units.items()}, d.injected_mwh[train].values, cap)
            a[test] = np.minimum(k * units[mount][test], cap)
            fits.append((mount, k / cap))
        t = up & working & (month != m)
        if t.sum() > 500:
            b[test & up] = envelope(d.injected_mwh, X, t, test & up, cap)
    mounts = [x for x, _ in fits]
    mount = max(set(mounts), key=mounts.count) if fits else None
    k = float(np.median([k for m, k in fits if m == mount])) if fits else np.nan
    return a, b, d.injected_mwh.quantile(0.999), mount, k


def one_plant(p, months, registry, forecast, regs_days):
    gen = {d: v for m in months for d, v in p["generation"].get(m, {}).items()}
    if not gen:
        return None
    days = sorted(gen)
    d = pd.DataFrame({"date": np.repeat(days, 24), "hour": np.tile(np.arange(1, 25), len(days)),
                      "injected_mwh": np.concatenate([gen[x] for x in days])}, index=parse.interval_end_utc(days))
    keep = ~d.index.duplicated()
    d = d[keep].sort_index()
    if p["registry_key"]:
        v = registry[p["registry_key"]]
        d["registry_mwh"] = [v[x][h - 1] if x in v else (0.0 if x in regs_days else np.nan) for x, h in zip(d.date, d.hour)]
    else:
        d["registry_mwh"] = np.nan
    k = pd.MultiIndex.from_arrays([d.date, d.hour])
    d["price_usd_mwh"] = parse.load_price(p["busbar"], months).reindex(k).values
    d["forecast_mwh"] = forecast.reindex(k).values if forecast is not None else np.nan
    cell = parse.irradiance_cell(p["lat"], p["lon"])
    d = d.join(parse.load_irradiance(cell, months)).join(parse.load_weather(parse.weather_cell(*cell), months))
    d = d.dropna(subset=["ghi", "dni", "dhi", "T2M", "WS10M"])
    if d.injected_mwh.max() < 0.5:
        return None
    sun = sun_position(d.index, p["lat"], p["lon"])
    d["available_mwh"], d["envelope_mwh"], cap, mount, ratio = estimate(d, sun)
    if d.available_mwh.isna().all():
        return None
    d["status"] = classify(d)
    d["zenith"] = sun.apparent_zenith
    f = d[(d.status == "unrestricted") & d.available_mwh.notna()]
    e = (f.available_mwh - f.injected_mwh) / cap * 100
    q = np.quantile(-e / 100 * cap, [0.05, 0.95]) if len(e) > 50 else (np.nan, np.nan)
    d["available_low_mwh"] = (d.available_mwh + q[0]).clip(0, cap).where(d.available_mwh > 0, 0)
    d["available_high_mwh"] = (d.available_mwh + q[1]).clip(0, cap).where(d.available_mwh > 0, 0)
    d.insert(0, "plant_id", p["plant_id"])
    info = {"plant_id": p["plant_id"], "observed_capacity_mw": round(cap, 3), "mount": mount,
            "effective_dc_ac": round(ratio, 3), "unrestricted_hours": len(e), "rmse": (e**2).mean() ** 0.5,
            "mae": e.abs().mean(), "bias": e.mean()}
    return d.rename_axis("time_utc").reset_index(), info


def build(months, workers=4):
    warnings.filterwarnings("ignore")
    plants = parse.northern_plants()
    with ProcessPoolExecutor(workers) as pool:
        gens = list(pool.map(parse.read_generation, [RAW / f"generation_{m}.csv" for m in months]))
        regs = list(pool.map(parse.read_registry, [RAW / f"registry_{m}.xlsx" for m in months]))
    registry = {}
    for r in regs:
        for n, v in r.items():
            registry.setdefault(n, {}).update(v)
    regs_days = {d for v in registry.values() for d in v}
    names = {n for g in gens for n in g}
    link = parse.link_names(plants, names, registry, parse.programme_names())
    plants = plants.join(link)
    fc = parse.load_forecast(months)
    jobs, missing = [], []
    for p in plants.to_dict("records"):
        if not p["generation_name"] or p["busbar"] is None:
            missing.append(p["name"])
            continue
        p["generation"] = {m: g.get(p["generation_name"], {}) for m, g in zip(months, gens)}
        p["registry_key"] = p["registry_key"] if isinstance(p["registry_key"], str) else None
        jobs.append((p, fc.xs(p["plant_id"]) if p["plant_id"] in fc.index.levels[0] else None))
    run = partial(_job, months=tuple(months), registry=registry, regs_days=regs_days)
    with ProcessPoolExecutor(workers) as pool:
        done = [x for x in pool.map(run, jobs, chunksize=2) if x]
    hourly = pd.concat([x[0] for x in done], ignore_index=True)
    info = pd.DataFrame([x[1] for x in done])
    plants = plants.merge(info, on="plant_id", how="inner")
    plants["storage_coupled"] = plants.plant_id.isin(parse.OVERRIDES["storage_coupled"])
    plants["busbar_code"] = plants.busbar.map(parse.BUSBARS)
    plants["in_registry"] = plants.registry_key.notna()
    return hourly, plants, missing


def _job(job, months, registry, regs_days):
    p, fc = job
    r = {p["registry_key"]: registry[p["registry_key"]]} if p["registry_key"] else {}
    return one_plant(p, months, r, fc, regs_days)


COLUMNS = ["plant_id", "time_utc", "date", "hour", "status", "injected_mwh", "available_mwh", "available_low_mwh",
           "available_high_mwh", "envelope_mwh", "registry_mwh", "forecast_mwh", "price_usd_mwh", "ghi", "dni", "dhi",
           "T2M", "WS10M", "zenith"]


def write(hourly, plants, out=OUT):
    """Parquet partitioned by month, sorted by plant so that one plant reads few row groups."""
    h = hourly[COLUMNS].copy()
    num = h.select_dtypes("float").columns
    h[num] = h[num].astype("float32").round(3)
    h["plant_id"], h["hour"] = h.plant_id.astype("int32"), h.hour.astype("int8")
    h["status"] = h.status.astype("category")
    (out / "hourly").mkdir(parents=True, exist_ok=True)
    for m, x in h.groupby(h.date.str[:7]):
        x.sort_values(["plant_id", "time_utc"]).to_parquet(out / "hourly" / f"{m}.parquet", index=False, compression="zstd")
    plants.round(3).to_parquet(out / "plants.parquet", index=False)
    plants.round(3).to_csv(out / "plants.csv", index=False)


def read(out=OUT):
    h = pd.concat([pd.read_parquet(f) for f in sorted((out / "hourly").glob("*.parquet"))], ignore_index=True)
    h["status"] = h.status.astype(str)
    return h, pd.read_parquet(out / "plants.parquet")


def write_json(name, obj, out=OUT):
    (out / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False, allow_nan=False, default=float) + "\n")
