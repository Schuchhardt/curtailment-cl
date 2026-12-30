import json
import shutil
import zlib

import numpy as np
import pytest
from conftest import FIXTURES

from curtailment_cl import december, gates, release
from curtailment_cl.config import TEST_MONTH


@pytest.fixture(scope="module")
def last(sample):
    """The last month of the sample stands for the test month."""
    return sample[0].date.max()[:7]


@pytest.fixture(scope="module")
def winter(sample):
    """A month of the sample in which every gate has hours to compare."""
    h, plants = sample
    return gates.join(h[h.date.str[:7] == "2026-06"], plants)


def test_runs_only_when_the_month_is_the_last(sample):
    h = sample[0].iloc[:2].copy()
    for date, due in (("2026-11-30", False), ("2026-12-31", True), ("2027-01-31", False)):
        assert december.due(h.assign(date=date)) is due


def test_whole_run_is_valid_json(sample, last):
    r = december.run(*sample, n=5, month=last)
    json.dumps(r, allow_nan=False)
    assert r["coverage"]["complete"] and set(r["gates"]) == set(release.GATES)
    assert set(r["zones"]) == set(sample[1].zone)
    assert {g["outcome"] for z in (r["gates"], *r["zones"].values()) for g in z.values()} <= {"pass", "fail", "not decided"}


def test_same_figures_as_the_gates(winter):
    r = december.judge(winter, n=20)
    g = gates.gate4(winter, n=20)
    assert r["gate1"]["fleet"] == gates.gate1(winter)["fleet"] and r["gate2"]["fleet"] == gates.gate2(winter)["fleet"]
    assert r["gate3"]["ratio"] == gates.gate3(winter)["ratio"]
    assert r["gate4"]["placebo_held_out"]["interval_90"] == g["placebo_held_out"]["interval_90"]
    assert r["gate4"]["outcome"] == ("pass" if g["pass"] else "fail")


def test_too_little_data_is_not_a_pass(winter):
    cheap = winter[winter.status != "unrestricted"]
    r = december.judge(cheap, n=5)
    assert r["gate1"]["outcome"] == r["gate4"]["outcome"] == "not decided"
    r = december.judge(winter[(winter.status != "registry") & (winter.zenith > 85)], n=5)
    assert r["gate2"]["outcome"] == r["gate3"]["outcome"] == "not decided"
    # One group without matched hours is enough
    odd = ~winter.in_registry & (winter.plant_id % 2 == 1)
    assert december.judge(winter[~odd], n=5)["gate4"]["outcome"] == "not decided"


def test_a_model_that_reads_high_fails(winter):
    assert december.judge(winter.assign(available_mwh=winter.available_mwh + 0.06 * winter.cap), n=5)["gate1"]["outcome"] == "fail"


@pytest.mark.parametrize("column", ["injected_mwh", "price_usd_mwh", "registry_mwh", "available_mwh"])
def test_an_incomplete_month_shows_no_result(sample, last, column):
    h, plants = sample
    r = december.run(h.assign(**{column: h[column].where(h.date != f"{last}-30", np.nan)}), plants, n=5, month=last)
    assert not r["coverage"]["complete"] and "gates" not in r and "zones" not in r
    assert "Not run" in "\n".join(december.notes(r))


def test_capped_plants_are_left_out_and_shown_next_to_it(sample, last, monkeypatch):
    h, plants = sample
    out = plants.plant_id[~plants.in_registry].iloc[:2].tolist()
    monkeypatch.setattr(december, "LIMITED", out)
    r = december.run(h, plants, n=5, month=last)
    d = gates.join(h[h.date.str[:7] == last], plants)
    assert r["left_out"]["plants"] == d[d.plant_id.isin(out)].plant_id.nunique() > 0
    assert r["gates_with_every_plant"] == december.clean(december.judge(d, n=5))
    assert r["gates"] == december.clean(december.judge(d[~d.plant_id.isin(out)], n=5))
    assert r["gates"]["gate4"]["placebo"]["plants"] < r["gates_with_every_plant"]["gate4"]["placebo"]["plants"]


def test_the_list_of_capped_plants_does_not_change():
    """Frozen before December was seen. The official list may replace it, with its source, only before the result is known."""
    assert len(december.LIMITED) == len(set(december.LIMITED)) == 91
    assert zlib.crc32(json.dumps(december.LIMITED).encode()) == 3692653992


def test_blocks():
    """Two published plants on the edge of a block: with three decimals both are in development, as in docs/CLOUD_PROTOCOL.md."""
    assert not december.in_test_block(-18.50011, -70.10935) and not december.in_test_block(-34.00026, -70.63098)
    assert december.in_test_block(-34.3572, -71.0052) and not december.in_test_block(-22.5331, -68.8204)


def test_release_carries_the_test(sample, last, tmp_path, monkeypatch, expected):
    data = tmp_path / "data"
    shutil.copytree(FIXTURES, data)
    (data / "gates.json").write_text(json.dumps(expected["gates"]))
    (data / "findings.json").write_text(json.dumps({"period": [f"{expected['months'][i]}-01" for i in (0, -1)]}))
    (data / "siting.json").write_text("{}")
    (data / "prices.parquet").write_bytes(b"")
    assert last != TEST_MONTH
    monkeypatch.setattr(release, "TEST_MONTH", last)
    with pytest.raises(SystemExit, match="december.json"):
        release.build("v1.1", data, tmp_path / "dist")
    (data / "december.json").write_text(json.dumps(december.run(*sample, n=5, month=last)))
    assert "december.json" in {f.name for f in release.build("v1.1", data, tmp_path / "dist")}
    assert f"## Test of {last}" in (tmp_path / "dist-notes.md").read_text()
