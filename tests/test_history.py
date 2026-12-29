import pytest

from curtailment_cl.history import joins, one_name, summary

DAY = [0.0] * 12 + [5.0] + [0.0] * 11


def test_two_names_become_one_series():
    got = one_name({"FV BOLERO": {"2022-02-20": DAY}, "PFV BOLERO": {"2022-02-20": [0.0] * 24, "2022-02-22": DAY}, "OTHER": {}})
    assert set(got) == {"PFV BOLERO", "OTHER"}
    assert got["PFV BOLERO"] == {"2022-02-20": DAY, "2022-02-22": DAY}


def test_two_names_with_energy_on_one_day_are_refused():
    with pytest.raises(ValueError, match="both have energy"):
        one_name({"FV BOLERO": {"2022-02-20": DAY}, "PFV BOLERO": {"2022-02-20": DAY}})


def year(mae=2.0, gate3=True, gate4=True):
    s = {"rmse": 3.0, "mae": mae, "bias": 1.0}
    return {"gate1": {"fleet": s, "months": {"2023-12": {**s, "mae": 9}, "2024-01": s, "2024-02": {**s, "mae": 9}}, "pass": False},
            "gate2": {"pass": True}, "gate4": {"pass": gate4},
            "gate3": {"pass": gate3, "months": {"2024-01": {}, "2024-02": {}}, "registry_gwh": 1.0, "physical_gwh": 1.1, "ratio": 1.1}}


def test_a_year_joins_on_the_fleet_error_and_the_registry_only():
    assert joins(year(gate4=False))
    assert not joins(year(gate3=False)) and not joins(year(mae=8))


def test_summary_keeps_failed_years_and_ignores_months_of_another_year():
    a, = summary({"2024": year(gate3=False, gate4=False), "all": year()})
    assert (a["from"], a["to"], a["joined"], a["passes"], a["months_outside"]) == ("2024-01", "2024-02", False, [True, True, False, False], ["2024-02"])
