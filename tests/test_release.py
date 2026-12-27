import hashlib
import json
import shutil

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
    return d


def test_release_files(data, tmp_path, expected):
    out = tmp_path / "dist"
    release.build("v1.4", data, out)
    assert {f.name for f in out.iterdir()} == {
        "curtailment-cl-v1.4.parquet", "curtailment-cl-v1.4.csv.gz", "plants.parquet", "plants.csv", "gates.json",
        "findings.json", "siting.json", "SHA256SUMS"}
    sums = dict(reversed(x.split()) for x in (out / "SHA256SUMS").read_text().splitlines())
    assert len(sums) == 7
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
