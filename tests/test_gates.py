"""The gates reproduce the frozen result, and each one can fail when a known fault is injected."""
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
