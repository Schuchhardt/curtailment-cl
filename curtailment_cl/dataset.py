"""Build the published dataset: one row per plant and hour, plus one row per plant."""
import json
import shutil
import warnings
from concurrent.futures import ProcessPoolExecutor
from functools import partial

import numpy as np
import pandas as pd

from . import instructions, notices
from .config import (
    DAY_GHI,
    MIN_TRAIN_HOURS,
    OUT,
    PRICE_FREE,
    PRICE_ZERO,
    RAW,
    REDUCED_DAYS,
    REDUCED_RATIO,
    SOUTH_BUSBAR,
)
from .ingest import parse
from .model.envelope import envelope, geometry
from .model.physics import Calibration, candidates, output, sun_position, under_cloud

STATUS = ("night", "outage", "reduced", "registry", "unrestricted", "low_price", "zero_price", "no_price", "no_irradiance")


def classify(d):
    """Hour class. Order matters: a day without output is never counted as curtailment. A registry entry comes before
    a partial outage, because sustained curtailment also lowers the peak output."""
    day_total = d.groupby("date").injected_mwh.transform("sum")
    peak = d.groupby("date").agg(g=("injected_mwh", "max"), e=("available_mwh", "max"))
    peak.index = pd.to_datetime(peak.index)
    roll = peak.rolling(f"{REDUCED_DAYS}D", center=True, min_periods=1).max()
    reduced = d.date.map(dict(zip(roll.index.strftime("%Y-%m-%d"), roll.g < REDUCED_RATIO * roll.e)))
    v, p = d.registry_mwh.fillna(0), d.price_usd_mwh
    return np.select([d.ghi <= DAY_GHI, day_total <= 0, d.available_mwh.isna(), v > 0, reduced.astype(bool), p.isna(), p > PRICE_FREE, p > PRICE_ZERO],
                     ["night", "outage", "no_irradiance", "registry", "reduced", "no_price", "unrestricted", "low_price"], "zero_price")


def estimate(d, sun, units, skip=False, only=None, past=None):
    """Leave-one-month-out estimates: (physical, envelope of the output, envelope of the physical estimate, capacity, design). The month being estimated never takes part in its own
    calibration. The registry only selects which hours are unrestricted; its values are not used.
    `skip` marks hours that must not calibrate the plant (partial outages).
    `only` estimates one month, and `past` then has the published estimates of the others."""
    X, up = geometry(sun, d.index), sun.apparent_zenith < 90
    working = d.groupby("date").injected_mwh.transform("sum") > 0
    known = d[["ghi", "dni", "dhi", "T2M", "WS10M"]].notna().all(axis=1)
    free = known & ~pd.Series(skip, d.index) & (d.ghi > DAY_GHI) & working & (d.registry_mwh.fillna(0) <= 0) & (d.price_usd_mwh > PRICE_FREE)
    month = d.date.str[:7]
    train = {n: u[free] for n, u in units.items()}
    a, b, fits, done = pd.Series(np.nan, d.index) if past is None else past.copy(), pd.Series(0.0, d.index), [], {}
    wanted = [only] if only else sorted(month.unique())
    for m in wanted:
        test = month == m
        cap = d.injected_mwh[~test].quantile(0.999)
        if not cap > 0:
            continue
        if (free & ~test).sum() >= MIN_TRAIN_HOURS:
            if cap not in done:
                done = {cap: Calibration(train, d.injected_mwh[free].values, month[free].values, cap)}
            design, k = done[cap].fit(m)
            a[test] = cap * output(units[design][test], k)
            fits.append((*design, k))
        t = up & working & ~test
        if t.sum() > 500:
            b[test & up] = envelope(d.injected_mwh, X, t, test & up, cap)
    c = pd.Series(0.0, d.index)     # the same envelope fitted to the estimate, on the same hours: gate 2 compares the two
    for m in wanted:
        test = month == m
        t = up & working & ~test & a.notna()
        if t.sum() > 500:
            c[test & up] = envelope(a, X, t, test & up, a.max())
    f = pd.DataFrame(fits, columns=["mount", "shape", "shift_minutes", "effective_dc_ac"])
    mount = f.mount.mode()[0] if fits else None
    f = f[f.mount == mount]
    design = {"mount": mount, "effective_dc_ac": round(float(f.effective_dc_ac.median()), 3), "shift_minutes": float(f.shift_minutes.median())}
    return a.where(known), b, c, d.injected_mwh.quantile(0.999), design


def inputs(p, months, registry, forecast):
    """Everything known about the hours of one plant before the estimate, or None if it has no generation."""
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
        d["registry_mwh"] = [v[x][h - 1] if x in v else np.nan for x, h in zip(d.date, d.hour)]
    else:
        d["registry_mwh"] = np.nan
    k = pd.MultiIndex.from_arrays([d.date, d.hour])
    d["price_usd_mwh"] = parse.load_price(p["busbar"], months).reindex(k).values
    d["south_price_usd_mwh"] = parse.load_price(SOUTH_BUSBAR, months).reindex(k).values
    d["forecast_mwh"] = forecast.reindex(k).values if forecast is not None else np.nan
    cell = parse.irradiance_cell(p["lat"], p["lon"])
    return d.join(parse.load_irradiance(cell, months)).join(parse.load_weather(parse.weather_cell(*cell), months))


def designs(d, lat, lon):
    """(sun position, output of every design the plant may have)."""
    sky = d.fillna({"T2M": 15, "WS10M": 3}).fillna({"ghi": 0, "dni": 0, "dhi": 0})
    return sun_position(d.index, lat, lon), candidates(under_cloud(sky, lat, lon), lat, lon)


def one_plant(p, months, registry, forecast):
    d = inputs(p, months, registry, forecast)
    if d is None or d.injected_mwh.max() < 0.5:
        return None
    sun, units = designs(d, p["lat"], p["lon"])
    d["available_mwh"], d["envelope_mwh"], d["model_envelope_mwh"], cap, design = estimate(d, sun, units)
    if d.available_mwh.isna().all():
        return None
    # The hours of a partial outage are only known once there is an estimate: find them, calibrate again without them
    d["available_mwh"], d["envelope_mwh"], d["model_envelope_mwh"], cap, design = estimate(d, sun, units, classify(d) == "reduced")
    if d.available_mwh.isna().all():
        return None
    d["status"] = classify(d)
    d["zenith"] = sun.apparent_zenith
    return finish(d, p["plant_id"], cap, design)


def finish(d, plant_id, cap, design):
    """(rows with their band, what is known about the plant), from the errors in unrestricted hours."""
    f = d[(d.status == "unrestricted") & d.available_mwh.notna()]
    e = (f.available_mwh - f.injected_mwh) / cap * 100
    q = np.quantile(-e / 100 * cap, [0.05, 0.95]) if len(e) > 50 else (np.nan, np.nan)
    d["available_low_mwh"] = (d.available_mwh + q[0]).clip(0, cap).where(d.available_mwh > 0, 0)
    d["available_high_mwh"] = (d.available_mwh + q[1]).clip(0, cap).where(d.available_mwh > 0, 0)
    d.insert(0, "plant_id", plant_id)
    info = {"plant_id": plant_id, "observed_capacity_mw": round(cap, 3), **design, "band_low_mwh": q[0], "band_high_mwh": q[1],
            "unrestricted_hours": len(e), "rmse": (e**2).mean() ** 0.5,
            "mae": e.abs().mean(), "bias": e.mean()}
    return d.rename_axis("time_utc").reset_index(), info


def sources(months, workers):
    """(plants with their names in each source, generation by month, registry, day-ahead programme)."""
    plants = parse.solar_plants()
    with ProcessPoolExecutor(workers) as pool:
        gens = list(pool.map(parse.read_generation, [RAW / f"generation_{m}.csv" for m in months]))
        regs = list(pool.map(parse.read_registry, [RAW / f"registry_{m}.xlsx" for m in months]))
    registry = {}
    for r in regs:
        for n, v in r.items():
            registry.setdefault(n, {}).update(v)
    names = {n for g in gens for n in g}
    known = set(registry)
    link = parse.link_names(plants, names, registry, parse.programme_names())
    plants = plants.join(link)
    loose = {n: round(sum(map(sum, registry[n].values())) / 1e3, 1) for n in known - set(link.registry_key.dropna())}
    print("registry names without a plant here, GWh (other regions, or a new spelling):",
          {n: v for n, v in sorted(loose.items(), key=lambda t: -t[1]) if v >= 1})
    return plants, gens, registry, parse.load_forecast(months)


def build(months, workers=4):
    warnings.filterwarnings("ignore")
    plants, gens, registry, fc = sources(months, workers)
    jobs, missing = [], []
    for p in plants.to_dict("records"):
        if not p["generation_name"] or p["busbar"] is None:
            missing.append(p["name"])
            continue
        p["generation"] = {m: g.get(p["generation_name"], {}) for m, g in zip(months, gens)}
        p["registry_key"] = p["registry_key"] if isinstance(p["registry_key"], str) else None
        jobs.append((p, fc.xs(p["plant_id"]) if p["plant_id"] in fc.index.levels[0] else None))
    run = partial(_job, months=tuple(months), registry=registry)
    with ProcessPoolExecutor(workers) as pool:
        done = [x for x in pool.map(run, jobs, chunksize=2) if x]
    hourly = pd.concat([x[0] for x in done], ignore_index=True)
    absent = set(months) - set(hourly.date.str[:7])
    if absent:
        raise RuntimeError(f"no rows for {sorted(absent)}")
    info = pd.DataFrame([x[1] for x in done])
    missing += [n for i, n in zip(plants.plant_id, plants.name) if i not in set(info.plant_id) and n not in missing]
    missing += [f"{n} (no coordinates)" for n in parse.solar_plants(located=False).get("name", [])]
    plants = labels(plants.merge(info, on="plant_id", how="inner"))
    return add_official(hourly, plants, months, workers), plants, missing


def labels(plants):
    plants["storage_coupled"] = plants.plant_id.isin(parse.OVERRIDES["storage_coupled"])
    plants["busbar_code"] = plants.busbar.map(parse.BUSBARS)
    plants["in_registry"] = plants.registry_key.notna()
    # A plant that is limited almost always never shows its real capacity, and the estimate is clipped at what it showed
    plants["capacity_understated"] = plants.in_registry & (plants.observed_capacity_mw < REDUCED_RATIO * plants.net_capacity_mw)
    plants["comparable"] = ~plants.storage_coupled & ~plants.capacity_understated
    return plants


def add_official(hourly, plants, months, workers=4):
    """What was ordered and declared, next to the finished estimates. It takes no part in them."""
    return notices.add(add_orders(hourly, plants, months, workers), plants, months)


def add_orders(hourly, plants, months, workers=4):
    """Dispatch instructions, hour by hour."""
    with ProcessPoolExecutor(workers) as pool:
        found = [x for x in pool.map(instructions.load, months) if x is not None]
    if not found:
        return hourly.assign(**dict.fromkeys(instructions.COLUMNS, np.nan))
    ids = plants.dropna(subset=["registry_key"])[["plant_id", "registry_key"]].rename(columns={"registry_key": "key"})
    orders = pd.concat(found).merge(ids, on="key").drop(columns="key")
    return hourly.merge(orders, on=["plant_id", "date", "hour"], how="left", validate="many_to_one")


def _job(job, months, registry):
    p, fc = job
    r = {p["registry_key"]: registry[p["registry_key"]]} if p["registry_key"] else {}
    return one_plant(p, months, r, fc)


COLUMNS = ["plant_id", "time_utc", "date", "hour", "status", "injected_mwh", "available_mwh", "available_low_mwh",
           "available_high_mwh", "envelope_mwh", "model_envelope_mwh", "registry_mwh", "forecast_mwh", "price_usd_mwh", "south_price_usd_mwh", "ghi", "dni", "dhi",
           "T2M", "WS10M", "zenith", *instructions.COLUMNS, *notices.COLUMNS]


def write(hourly, plants, out=OUT, keep=False):
    """Parquet partitioned by month, sorted by plant so that one plant reads few row groups. `keep` leaves the other months as they are."""
    h = hourly[COLUMNS].copy()
    num = h.select_dtypes("float").columns
    h[num] = h[num].astype("float32").round(3)
    h["plant_id"], h["hour"] = h.plant_id.astype("int32"), h.hour.astype("int8")
    h["status"], h["order_zone"] = h.status.astype("category"), h.order_zone.replace("", np.nan).astype("category")
    if not keep:
        shutil.rmtree(out / "hourly", ignore_errors=True)   # months of an earlier build must not stay next to the new ones
    (out / "hourly").mkdir(parents=True, exist_ok=True)
    for m, x in h.groupby(h.date.str[:7]):
        x.sort_values(["plant_id", "time_utc"]).to_parquet(out / "hourly" / f"{m}.parquet", index=False, compression="zstd")
    plants.round(3).to_parquet(out / "plants.parquet", index=False)
    plants.round(3).to_csv(out / "plants.csv", index=False)


def read(out=OUT):
    h = pd.concat([pd.read_parquet(f) for f in sorted((out / "hourly").glob("*.parquet"))], ignore_index=True)
    for c in ("date", "status", "order_zone"):      # one shared text per value: ten million separate ones do not fit in memory
        h[c] = h[c].astype("category").astype(object)
    return h, pd.read_parquet(out / "plants.parquet")


def write_json(name, obj, out=OUT):
    (out / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False, allow_nan=False, default=float) + "\n")
