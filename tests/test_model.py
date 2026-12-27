import numpy as np
import pandas as pd
import pytest

from curtailment_cl.dataset import classify, estimate


@pytest.fixture(scope="module")
def base(plant):
    return estimate(*plant)


def test_estimate_recovers_the_made_up_plant(plant, base):
    d, *_ = plant
    a, b, _, cap, design = base
    assert cap == pytest.approx(50, rel=0.01) and design["effective_dc_ac"] == pytest.approx(1.3, rel=0.02)
    assert design["mount"] == "tracker" and design["shift_minutes"] == 0
    day = d.ghi > 50
    assert (a - d.injected_mwh)[day].abs().mean() < 0.01 * cap
    assert b[day].between(0, cap).all()


def test_estimate_does_not_hide_a_clock_shift(plant):
    """The calibration (one scale per plant) must not absorb a one-hour error between generation and irradiance."""
    d, sun, units = plant
    late = d.assign(injected_mwh=d.injected_mwh.shift(1).fillna(0))
    a, _, _, cap, *_ = estimate(late, sun, units)
    e = (a - late.injected_mwh)[late.ghi > 50] / cap * 100
    assert (e**2).mean() ** 0.5 > 11


def change_month(d, month, factor):
    return d.assign(injected_mwh=d.injected_mwh.where(d.date.str[:7] != month, d.injected_mwh * factor))


def test_estimated_month_is_left_out(plant, base):
    """Lower output in one month does not change its own estimate; lower output in the others does. Capacity unchanged."""
    d, sun, units = plant
    a, b, _, cap, *_ = estimate(change_month(d, "2026-03", 0.8), sun, units)
    m = d.date.str[:7] == "2026-03"
    assert cap == pytest.approx(base[3])
    np.testing.assert_allclose(a[m], base[0][m])
    np.testing.assert_allclose(b[m], base[1][m])
    others = d.assign(injected_mwh=d.injected_mwh.where(m, d.injected_mwh * 0.8))
    assert estimate(others, sun, units)[0][m].sum() < 0.95 * base[0][m].sum()


def test_estimated_month_does_not_set_its_own_capacity(plant, base):
    d, sun, units = plant
    a, *_ = estimate(change_month(d, "2026-03", 1.2), sun, units)
    m = d.date.str[:7] == "2026-03"
    np.testing.assert_allclose(a[m], base[0][m])


def test_registry_values_never_enter_the_estimate(plant):
    d, sun, units = plant
    entry = (d.hour == 12) & (d.date.str[8:] < "10")
    one = estimate(d.assign(registry_mwh=np.where(entry, 1.0, 0.0)), sun, units)
    ten = estimate(d.assign(registry_mwh=np.where(entry, 10.0, 0.0)), sun, units)
    np.testing.assert_array_equal(one[0], ten[0])
    np.testing.assert_array_equal(one[1], ten[1])


def test_classify_priority():
    days = pd.date_range("2026-01-01", periods=90).strftime("%Y-%m-%d")
    d = pd.DataFrame({"date": np.repeat(days, 24), "hour": np.tile(np.arange(1, 25), 90)})
    sunny = d.hour.between(8, 19)
    d["ghi"], d["available_mwh"], d["injected_mwh"] = sunny * 800.0, sunny * 40.0, sunny * 38.0
    d["price_usd_mwh"], d["registry_mwh"] = 50.0, 0.0
    at = d.set_index(["date", "hour"]).index.get_loc
    outage, normal = days[5], days[10]
    d.loc[d.date == outage, ["injected_mwh", "registry_mwh"]] = 0, 30          # no output all day, registry entry
    d.loc[d.date >= days[50], ["injected_mwh", "registry_mwh"]] = 15, 5        # weeks at less than half, registry entry
    d.loc[at((normal, 2)), "registry_mwh"] = 5                                 # night wins over everything
    d.loc[at((normal, 10)), ["registry_mwh", "price_usd_mwh"]] = 5, np.nan     # registry wins over price
    d.loc[(d.date >= days[50]) & (d.hour == 16), "registry_mwh"] = 0           # same weeks, an hour without entry
    for hour, price in ((11, np.nan), (12, 10.01), (13, 10), (14, 1.01), (15, 1), (16, 0)):
        d.loc[at((normal, hour)), "price_usd_mwh"] = price
    d["status"] = classify(d)
    s = d.set_index(["date", "hour"]).status
    assert [s[normal, h] for h in (2, 10, 11, 12, 13, 14, 15, 16)] == [
        "night", "registry", "no_price", "unrestricted", "low_price", "low_price", "zero_price", "zero_price"]
    assert s[outage, 3] == "night" and s[outage, 12] == "outage"
    assert s[days[-1], 12] == "registry" and s[days[-1], 16] == "reduced" and s[days[30], 12] == "unrestricted"
