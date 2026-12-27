"""What changed to cover the whole country: names, prices over several months, quota, zones and the compact web data."""
import gzip
import json

import numpy as np
import pandas as pd
import pytest

from curtailment_cl import export, findings, gates
from curtailment_cl.config import ZONES
from curtailment_cl.ingest import fetch, parse


def test_a_renamed_series_is_one_plant(tmp_path):
    hours = [f"Hora {i}" for i in range(1, 25)]
    row = lambda name, day, v: ";".join([name, "Solar", f"{day}", *[str(v)] * 24])
    f = tmp_path / "g.csv"
    f.write_text("\n".join([";".join(["Llave", "Tipo", "Fecha", *hours]), row("PMGD PFV Ayla", "2026-11-01", 2),
                            row("PMGD PFV Ayla Solar", "2026-11-01", 3), row("X [EN_REVISION]", "2026-11-01", 1),
                            row("X [EN_REVISION]", "2026-11-01", 1)]), encoding="utf-8")
    g = parse.read_generation(f)
    assert set(g) == {"PMGD PFV Ayla", "X"} and g["PMGD PFV Ayla"]["2026-11-01"] == [5.0] * 24
    assert g["X"]["2026-11-01"] == [1.0] * 24          # a repeated row counts once


def test_prices_ask_six_months_at_a_time_and_refuse_partial_ones(tmp_path, monkeypatch):
    monkeypatch.setattr(fetch, "RAW", tmp_path)
    asked = []

    class Client:
        short = False

        def marginal_cost(self, bar, start, end):
            asked.append((start, end))
            days = pd.date_range(start, end).strftime("%Y-%m-%d")[:-1 if self.short else None]
            return [{"fecha": d, "hra": h, "min": 0, "cmg_usd_mwh_": 1.0} for d in days for h in range(24)]
    months = [str(m) for m in pd.period_range("2025-04", "2025-11", freq="M")]
    fetch.marginal_cost(months, ["B"], Client())
    assert sorted(asked) == [("2025-04-01", "2025-09-30"), ("2025-10-01", "2025-11-30")]
    slim = json.loads(gzip.decompress((tmp_path / "marginal_cost" / "2025-09" / "B.json.gz").read_bytes()))
    assert len(slim) == 30 * 24 and {r[0][:7] for r in slim} == {"2025-09"}
    fetch.marginal_cost(months, ["B"], Client())
    assert len(asked) == 2                       # nothing is asked twice
    late = Client()
    late.short = True
    with pytest.raises(RuntimeError, match="not fully published"):
        fetch.marginal_cost(["2025-12"], ["B"], late)


def test_quota_stays_under_both_limits(monkeypatch):
    now = [0.0]
    monkeypatch.setattr(fetch.time, "time", lambda: now[0])
    monkeypatch.setattr(fetch.time, "sleep", lambda s: now.__setitem__(0, now[0] + s))
    q, sent = fetch.Quota(), []
    for _ in range(500):
        q.wait(14)
        sent.append(now[0])
    t = np.array(sent)
    assert max(((t >= a) & (t < a + 60)).sum() for a in t) * 14 <= 600
    assert max(((t >= a) & (t < a + 3600)).sum() for a in t) * 14 <= 5000


def test_every_region_with_plants_has_one_zone():
    regions = [r for z in ZONES.values() for r in z]
    assert len(regions) == len(set(regions)) == 13


def test_fast_interval_equals_resampling_the_rows(joined):
    x = joined[joined.status.isin(["zero_price", "unrestricted"]) & (joined.available_mwh > 0.15 * joined.cap)].copy()
    x["y"], x["month"] = (x.available_mwh - x.injected_mwh) / x.cap * 100, x.date.str[:7]
    by, rng = [v for _, v in x.groupby("date")], np.random.default_rng(3)
    slow = [gates.matched_gap(pd.concat([by[i] for i in gates.draw_days(rng, len(by), 7)])) for _ in range(15)]
    assert gates.matched_gap_interval(x, n=15, seed=3, block=7) == [round(float(q), 2) for q in np.quantile(slow, [0.05, 0.95])]


def test_zones_add_up_and_show_a_failing_one(joined):
    d = joined.copy()
    ids = sorted(d.plant_id.unique())
    d["zone"] = np.where(d.plant_id.isin(ids[::2]), "norte_grande", "sur")
    d["injected_mwh"] = d.available_mwh * np.where(d.zone == "sur", 0.6, 1.0)
    z = findings.zones(d)
    assert set(z) == {"norte_grande", "sur"} and sum(v["plants"] for v in z.values()) == len(ids)
    assert z["norte_grande"]["gate1"] and not z["sur"]["gate1"] and z["sur"]["error"]["bias"] > 4


def test_web_band_is_the_estimate_plus_two_constants(sample):
    """The viewer rebuilds the band from two numbers per plant, so they must give the published limits."""
    h, plants = sample
    m = h.date.str[:7].max()
    for p in plants.itertuples():
        x = h[(h.plant_id == p.plant_id) & (h.date.str[:7] == m)]
        av = export.hourly(x, m)["av"][(x.date.str[8:].astype(int).values - 1) * 24 + x.hour.values - 1]
        for q, col in ((p.band_low_mwh, "available_low_mwh"), (p.band_high_mwh, "available_high_mwh")):
            built = np.where(av > 0, np.clip(av + q, 0, p.observed_capacity_mw), 0)
            assert np.allclose(built, x[col].astype(float), atol=0.005)


def test_web_columns_without_values_are_left_out(sample):
    h, plants = sample
    h = h.assign(month=h.date.str[:7])
    i = plants[~plants.in_registry].plant_id.iloc[0]
    m = h.month.max()
    x = export.hourly(h[(h.plant_id == i) & (h.month == m)], m)
    assert "reg" not in x and {"status", "inj", "av"} <= set(x)
    p = export.prices(h, plants)[plants.set_index("plant_id").busbar_code[i]][m]
    y = h[(h.plant_id == i) & (h.month == m)].dropna(subset="price_usd_mwh")
    assert np.allclose(p[(y.date.str[8:].astype(int) - 1) * 24 + y.hour - 1], y.price_usd_mwh)
