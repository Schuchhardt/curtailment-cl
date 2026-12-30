import gzip
import json

import numpy as np
import pandas as pd
import pytest

from curtailment_cl import notices
from curtailment_cl.ingest import fetch

PLANTS = pd.DataFrame({"plant_id": [7, 8], "name": ["PFV NORTE", "PMGD PFV SUR"], "registry_key": ["NORTE", None]})


def limit(**k):
    return {"id": "a", "type": "central_generadora", "instalacion_nombre": "PFV NORTE", "id_central": "7", "status": "pendiente", "potencia": "40",
            "fecha_perturbacion": "2026-06-10 10:30:00", "fecha_retorno_estimada": "2026-06-10 13:00:00", "fecha_efectiva_retorno": None,
            "modified": "2026-06-10 11:00:00"} | k


def work(**k):
    return {"id": "w", "type": "central_generadora", "instalacion_nombre": "PMGD PFV SUR [EN_REVISION]", "status": "pendiente", "tipo_solicitud": "desconexion",
            "fecha_inicio": "2026-06-02 09:00:00", "fecha_fin": "2026-06-02 11:00:00", "modified": "2026-05-20 11:00:00"} | k


@pytest.fixture
def hourly():
    day = pd.date_range("2026-06-01", "2026-06-30").strftime("%Y-%m-%d")
    return pd.DataFrame([(p, d, h) for p in (7, 8) for d in day for h in range(1, 25)], columns=notices.KEYS)


def run(monkeypatch, tmp_path, hourly, limits=(), works=()):
    monkeypatch.setattr(notices, "RAW", tmp_path)
    (tmp_path / "notices").mkdir(exist_ok=True)
    for (kind, month), rows in {("limits", "2026-06"): limits, ("works", "2026-05"): works}.items():
        (tmp_path / "notices" / f"{kind}_{month}.json.gz").write_bytes(gzip.compress(json.dumps(list(rows)).encode()))
    out = notices.add(hourly, PLANTS, ["2026-06"])
    assert len(out) == len(hourly)
    return out.set_index(notices.KEYS)


def test_share_of_each_hour(monkeypatch, tmp_path, hourly):
    x = run(monkeypatch, tmp_path, hourly, [limit()], [work()])
    a = x.loc[7, "2026-06-10"]
    assert a.limit_notice.loc[10:14].tolist() == [0, 0.5, 1, 1, 0] and a.limit_notice_mw.loc[11] == 40 and np.isnan(a.limit_notice_mw.loc[14])
    assert x.loc[8, "2026-06-02"].work_notice.loc[9:12].tolist() == [0, 1, 1, 0]      # created the month before, found by name
    assert x.limit_notice.sum() == 2.5 and x.work_notice.sum() == 2


def test_real_end_and_last_correction_win(monkeypatch, tmp_path, hourly):
    x = run(monkeypatch, tmp_path, hourly, [limit(), limit(fecha_efectiva_retorno="2026-06-10 11:30:00", modified="2026-06-11 00:00:00"),
                                            limit(id="b", potencia=None), limit(id="c", status="anulado", fecha_retorno_estimada="2026-06-20 00:00:00")])
    assert x.limit_notice.sum() == 2.5      # b still goes to 13:00, and adds nothing twice
    assert x.limit_notice_mw.notna().sum() == 2


def test_past_the_month_and_other_requests(monkeypatch, tmp_path, hourly):
    x = run(monkeypatch, tmp_path, hourly, [limit(fecha_perturbacion="2026-05-30 00:00:00", fecha_retorno_estimada="2026-07-15 00:00:00")],
            [work(tipo_solicitud="intervencion"), work(id="n", instalacion_nombre="PFV OTRA"), work(id="z", fecha_inicio=None)])
    assert (x.loc[7].limit_notice == 1).all() and x.work_notice.sum() == 0


def test_no_names_of_people_are_kept(monkeypatch, tmp_path):
    class Client:
        def rows(self, path, **k):
            yield limit(observacion="llamar a una persona", tipo_solicitud="desconexion") | {"fecha_inicio": None, "fecha_fin": None}
            yield limit(type="linea")
    monkeypatch.setattr(fetch, "RAW", tmp_path)
    fetch.notices("2026-06", Client())
    files = sorted((tmp_path / "notices").iterdir())
    assert len(files) == 6
    for f in files:
        (row,) = json.loads(gzip.decompress(f.read_bytes()))
        assert "observacion" not in row
