import numpy as np
import pandas as pd
import pytest
from conftest import FIXTURES

from curtailment_cl import dataset, extend


@pytest.fixture
def published(tmp_path, sample):
    """The sample as a release has it: one file sorted by plant, and the table of plants."""
    h, plants = sample
    f = tmp_path / "release.parquet"
    h.sort_values(["plant_id", "time_utc"]).to_parquet(f, index=False)
    out = tmp_path / "data"
    out.mkdir()
    plants.to_parquet(out / "plants.parquet", index=False)
    return f, out


def test_unpack_gives_back_every_month(published, sample):
    f, out = published
    months = extend.unpack(f, out)
    assert months == sorted(x.stem for x in (FIXTURES / "hourly").glob("*.parquet"))
    key = ["plant_id", "time_utc"]
    a, b = (x.sort_values(key, ignore_index=True)[list(sample[0].columns)] for x in (dataset.read(out)[0], sample[0]))
    pd.testing.assert_frame_equal(a, b, check_dtype=False, check_categorical=False)
    with pytest.raises(SystemExit, match="already has months"):
        extend.unpack(f, out)


def test_refuses_a_hole_or_an_old_month(published):
    f, out = published
    months = extend.unpack(f, out)
    for month, why in ((str(pd.Period(months[-1]) + 2), "end the month before"), (months[-2], "full build")):
        with pytest.raises(SystemExit, match=why):
            extend.extend(month, out)


def test_last_month_is_the_one_of_a_full_build(plant, tmp_path, monkeypatch):
    """The same made-up plant, built whole, and built without its last month and then extended."""
    d = plant[0]
    d = d.assign(south_price_usd_mwh=50.0, forecast_mwh=np.nan)
    d.loc[d.date.between("2026-03-10", "2026-03-14"), "injected_mwh"] = 0        # an outage
    p = {"plant_id": 7, "lat": -26.0, "lon": -70.0, "registry_key": None}
    month, seen = "2026-05", {}
    d = d[d.date.str[:7] <= month]

    def inputs(p, months, registry, forecast):
        seen["months"] = months
        return d[d.date.str[:7].isin(months)].copy()
    monkeypatch.setattr(dataset, "inputs", inputs)
    months = tuple(sorted(d.date.str[:7].unique()))
    full, _ = dataset.one_plant(p, months, {}, None)
    start, info = dataset.one_plant(p, months[:-1], {}, None)
    extra = dict.fromkeys([*dataset.instructions.COLUMNS, *dataset.notices.COLUMNS], np.nan)
    plants = pd.DataFrame([info])
    dataset.write(start.assign(**extra | {"order_zone": ""}), plants, tmp_path)
    before = {f.name: f.read_bytes() for f in (tmp_path / "hourly").iterdir()}

    rows, line = extend.one_plant(p | {k: info[k] for k in extend.DESIGN}, month, {}, None, tmp_path)
    assert seen["months"] == (month,)                       # nothing of the earlier months is read from raw files
    assert set(rows.date.str[:7]) == {month}
    whole = full[full.date.str[:7] == month].reset_index(drop=True)
    rows = rows.reset_index(drop=True)
    assert (rows.status == whole.status).all()
    # MW, of 50. The published rows have three decimals. The last column is fitted on the estimates of the earlier months, and a full build
    # makes those again with the new month
    for c, most in (("available_mwh", 0.01), ("envelope_mwh", 0.01), ("model_envelope_mwh", 0.2)):
        assert (rows[c] - whole[c]).abs().max() < most, c
    assert line["observed_capacity_mw"] == pytest.approx(50, abs=0.1) and line["mount"] == info["mount"]

    dataset.write(rows.assign(**extra | {"order_zone": ""}), plants, tmp_path, keep=True)
    after = {f.name: f.read_bytes() for f in (tmp_path / "hourly").iterdir()}
    assert set(after) == set(before) | {f"{month}.parquet"} and all(after[n] == before[n] for n in before)
