"""The gates reproduce the frozen result, and each one can fail when a known fault is injected."""
import json

import numpy as np
import pytest

from curtailment_cl import gates


def compare(got, want, path=""):
    if isinstance(want, dict):
        assert set(got) == set(want), path
        for k in want:
            compare(got[k], want[k], f"{path}/{k}")
    elif isinstance(want, (bool, str)) or want is None:
        assert got == want, path
    elif isinstance(want, list):
        assert len(got) == len(want), path
        for i, (g, w) in enumerate(zip(got, want)):
            compare(g, w, f"{path}[{i}]")
    else:
        assert got == pytest.approx(want, rel=1e-3, abs=0.03), path


def test_sample_is_complete(sample, expected):
    h, plants = sample
    assert len(h) == expected["rows"]
    assert sorted(h.date.str[:7].unique()) == expected["months"]
    assert set(h.plant_id) == set(plants.plant_id) == set(expected["plant_ids"])
    assert (plants.in_registry & ~plants.storage_coupled).any() and (~plants.in_registry).any() and plants.storage_coupled.any()


def test_gates_reproduce_expected(sample, expected):
    compare(gates.run(*sample, n=expected["bootstrap"]), expected["gates"])


def one_hour_late(d, column):
    return d.sort_values("time_utc").groupby("plant_id")[column].shift(1).fillna(0)


def test_clean_sample_passes(clean):
    assert gates.gate1(clean)["pass"] and gates.gate2(clean)["pass"] and gates.gate3(clean)["pass"]


def test_gate1_detects_one_hour_clock_shift(clean):
    d = clean.assign(injected_mwh=one_hour_late(clean, "injected_mwh"))
    assert not gates.gate1(d)["pass"]


def test_gate2_detects_one_hour_clock_shift(clean):
    """Estimator A follows the irradiance clock and B the generation clock."""
    d = clean.assign(envelope_mwh=one_hour_late(clean, "envelope_mwh"))
    assert not gates.gate2(d)["pass"]


@pytest.mark.parametrize("factor", [1000, 1 / 1000])
def test_gate3_detects_unit_error(clean, factor):
    assert not gates.gate3(clean.assign(registry_mwh=clean.registry_mwh * factor))["pass"]


def test_gate2_detects_8_percent_bias(clean):
    g = gates.gate2(clean.assign(model_envelope_mwh=clean.model_envelope_mwh * 1.08))
    assert not g["pass"] and g["fleet"]["bias"] < -gates.LIMITS["bias"]


def test_gate1_resolution(clean):
    """8 % of energy is about 4 % of capacity, the limit of gate 1: it may pass there. At 15 % it must not."""
    def biased(k):
        return gates.gate1(clean.assign(available_mwh=clean.available_mwh * k))
    assert 2 < biased(1.08)["fleet"]["bias"] < 5
    assert not biased(1.15)["pass"] and not biased(0.85)["pass"]


def test_faults_move_the_real_sample(joined):
    """Same faults on the untouched sample, whatever its own gate results are."""
    base = gates.gate1(joined)["fleet"]
    late = gates.gate1(joined.assign(injected_mwh=one_hour_late(joined, "injected_mwh")))["fleet"]
    high = gates.gate1(joined.assign(available_mwh=joined.available_mwh * 1.08))["fleet"]
    assert late["rmse"] > base["rmse"] + 3
    assert high["bias"] > base["bias"] + 2
    assert not gates.gate3(joined.assign(registry_mwh=joined.registry_mwh * 1000))["pass"]


def test_gate4_separates_real_gap_from_model_error(clean):
    """A gap at zero price in curtailable plants only passes. The same gap in every plant is a model error and fails."""
    def withhold(sel):
        return clean.assign(injected_mwh=clean.injected_mwh.where(~sel, clean.injected_mwh * 0.85))
    zero = clean.status == "zero_price"
    assert gates.gate4(withhold(zero & clean.in_registry), n=20)["pass"]
    assert not gates.gate4(withhold(zero), n=20)["pass"]
    assert not gates.gate4(clean, n=20)["pass"]


def test_reason_split(joined):
    """The two parts add up to the gap under a limiting order that names a reason, and the shares stay between 0 and 1."""
    from curtailment_cl import findings
    c = findings.congestion(joined)
    for v in c.values():
        assert 0 <= v["line_share_interval_90"][0] <= v["line_share"] <= v["line_share_interval_90"][1] <= 1
        parts = {k: v["causes"][k]["gap_gwh"] for k in ("system", "line")}
        assert abs(parts["line"] / sum(parts.values()) - v["line_share"]) < 0.02
        for k, g in parts.items():
            assert abs(sum(v["months_gwh"][k].values()) - g) < 0.3


def split(d):
    """The clean sample as two zones, each with plants of both kinds, and a real gap at zero price in the plants of the registry."""
    d = d[d.comparable].copy()
    rank = d.groupby("in_registry").plant_id.rank("dense").astype(int)
    d["zone"] = np.where(rank % 2 == 0, "norte_grande", "sur")
    d["plant_id"] = d.plant_id * 2 + 1      # odd ids: every control counts as held out
    zero = (d.status == "zero_price") & d.in_registry
    return d.assign(injected_mwh=d.injected_mwh.where(~zero, d.injected_mwh * 0.85))


def test_zones_use_the_four_gates_on_their_own_plants(clean):
    z = gates.by_zone(split(clean), n=20)
    assert set(z) == {"norte_grande", "sur"}
    assert all(v["pass"] and not v["undecided"] and set(v["passed"]) == {"gate1", "gate2", "gate3", "gate4"} for v in z.values())


def test_opposite_errors_pass_together_and_fail_apart(clean):
    """The reason for the zones: an error of 5 % of capacity upwards in one and downwards in the other leaves the mean of both near zero."""
    d = split(clean)
    sign = np.where(d.zone == "sur", 1, -1)
    d["available_mwh"] = d.available_mwh + 0.05 * sign * d.cap * (d.status == "unrestricted")
    z = gates.by_zone(d, n=20)
    assert abs(gates.gate1(d)["fleet"]["bias"]) < gates.LIMITS["bias"]
    assert z["sur"]["gate1"]["fleet"]["bias"] > 4 and z["norte_grande"]["gate1"]["fleet"]["bias"] < -4
    assert not any(v["passed"]["gate1"] or v["pass"] for v in z.values())


def test_a_gate_that_cannot_be_decided_is_not_passed(clean):
    d = split(clean)
    d = d[(d.zone == "norte_grande") | ~d.in_registry]      # one zone keeps its control plants only
    z = gates.by_zone(d, n=20)
    assert set(z["sur"]["undecided"]) == {"gate3", "gate4"} and "gate4" not in z["sur"]
    assert not z["sur"]["passed"]["gate3"] and not z["sur"]["pass"] and z["norte_grande"]["pass"]
    json.dumps(z, allow_nan=False, default=float)
