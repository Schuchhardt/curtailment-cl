import pandas as pd
import pytest

from curtailment_cl import siting


def series(price):
    days = pd.date_range("2026-01-01", periods=60).strftime("%Y-%m-%d")
    return pd.DataFrame([(d, h, price(h)) for d in days for h in range(1, 25)], columns=["date", "hour", "price"])


def test_metrics_on_a_known_series():
    """Eight free hours in the middle of every day, 90 USD/MWh the rest."""
    m = siting.metrics(series(lambda h: 0.0 if 10 <= h <= 17 else 90.0))
    assert m["days"] == 60 and m["mean_price"] == 60
    assert m["hours_per_year_below"] == {str(t): 8 * 365 for t in siting.THRESHOLDS}
    assert m["free_by_hour"] == [1.0 if 10 <= h <= 17 else 0.0 for h in range(1, 25)]
    assert m["median_free_stretch_h"] == 8 and m["days_with_4_free_hours"] == 1
    assert {k: m["cost_running_cheapest_hours"][k] for k in ("4", "8", "12", "16", "24")} == {"4": 0, "8": 0, "12": 30, "16": 45, "24": 60}
    assert m["cost_8h_using_yesterday"] == 0
    assert m["free_by_month"] == pytest.approx({"2026-01": 1 / 3, "2026-02": 1 / 3, "2026-03": 1 / 3}, abs=1e-3)


def test_metrics_without_free_hours():
    m = siting.metrics(series(lambda h: 50.0))
    assert m["median_free_stretch_h"] == 0 and m["hours_per_year_below"]["40"] == 0


def test_last_year_ignores_incomplete_months():
    days = pd.date_range("2025-01-01", "2026-03-10").strftime("%Y-%m-%d")
    window = siting.last_year(days)
    assert len(window) == 12 and window[0] == "2025-03" and window[-1] == "2026-02"


def test_runs():
    assert list(siting.runs([1, 1, 0, 1, 0, 0, 1, 1, 1])) == [2, 1, 3]
