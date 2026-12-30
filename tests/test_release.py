import hashlib
import json
import shutil
import tarfile

import duckdb
import pytest
from conftest import FIXTURES

from curtailment_cl import release


@pytest.fixture
def data(tmp_path, expected):
    d = tmp_path / "data"
    shutil.copytree(FIXTURES, d)
    (d / "gates.json").write_text(json.dumps(expected["gates"] | {"gate2": {"pass": False}}))
    (d / "findings.json").write_text(json.dumps({"period": [f"{expected['months'][i]}-01" for i in (0, -1)]}))
    (d / "siting.json").write_text("{}")
    (d / "prices.parquet").write_bytes(b"")
    return d


def test_release_files(data, tmp_path, expected):
    out = tmp_path / "dist"
    release.build("v1.4", data, out)
    assert {f.name for f in out.iterdir()} == {
        "curtailment-cl-v1.4.parquet", "curtailment-cl-v1.4.csv.gz", "plants.parquet", "plants.csv", "gates.json",
        "findings.json", "siting.json", "prices.parquet", "SHA256SUMS"}
    sums = dict(reversed(x.split()) for x in (out / "SHA256SUMS").read_text().splitlines())
    assert len(sums) == 8
    for name, s in sums.items():
        assert hashlib.sha256((out / name).read_bytes()).hexdigest() == s
    for ext in ("parquet", "csv.gz"):
        assert duckdb.sql(f"select count(*) from '{out}/curtailment-cl-v1.4.{ext}'").fetchall()[0][0] == expected["rows"]
    text = (tmp_path / "dist-notes.md").read_text()
    assert "Not all gates pass" in text and "| FAIL |" in text


def test_release_refuses_gates_of_another_build(data, tmp_path, expected):
    g = expected["gates"]
    g = g | {"gate3": g["gate3"] | {"months": {"2020-01": {}}}}
    (data / "gates.json").write_text(json.dumps(g))
    with pytest.raises(SystemExit, match="another build"):
        release.build("v1.4", data, tmp_path / "dist")


def test_release_refuses_incomplete_data(data, tmp_path, expected):
    if len(expected["months"]) > 2:
        (data / "hourly" / f"{expected['months'][1]}.parquet").unlink()
        with pytest.raises(SystemExit, match="hole"):
            release.build("v1.4", data, tmp_path / "dist")
    (data / "siting.json").unlink()
    with pytest.raises(SystemExit, match="siting"):
        release.build("v1.4", data, tmp_path / "dist")


@pytest.mark.parametrize("tags, new", [([], "v1.0"), (["v1.0", "v1.10", "v1.9", "note"], "v1.11")])
def test_next_version(tags, new):
    assert release.next_version(tags) == new


def test_site_figures_travel_in_the_release(data, tmp_path):
    site, out = tmp_path / "site", tmp_path / "dist"
    (site / "p").mkdir(parents=True)
    period, gates = json.loads((data / "findings.json").read_text())["period"], release.clean(json.loads((data / "gates.json").read_text()))
    (site / "p" / "7.json").write_text("{}")
    (site / "overview.json").write_text(json.dumps({"period": period, "gates": {}}))
    with pytest.raises(SystemExit, match="curtailment_cl.export"):
        release.build("v1.4", data, out, site)
    (site / "overview.json").write_text(json.dumps({"period": period, "gates": gates}))
    release.build("v1.4", data, out, site)
    packed = (out / release.SITE).read_bytes()
    with tarfile.open(out / release.SITE) as t:
        assert t.getnames() == ["data/overview.json", "data/p/7.json"]
    release.pack(site, out / release.SITE)
    assert (out / release.SITE).read_bytes() == packed      # the checksum does not depend on when it was made
    release.point("v1.4", out, tmp_path / "data.json")
    j = json.loads((tmp_path / "data.json").read_text())
    assert j["url"].endswith("/v1.4/site-data.tar.gz") and j["sha256"] == hashlib.sha256(packed).hexdigest()
