import gzip

import pandas as pd
import pytest

from curtailment_cl import instructions
from curtailment_cl.ingest.fetch import ORDER_FIELDS


def order(i, time, mw, why, level="CI", plant="PFV-ELROMERO"):
    v = {"id_instruccion": i, "fecha": "2026-10-20 00:00:00", "hora": time, "central": plant, "despacho": mw, "consigna": level,
         "motivo": why, "zona_desaclope": "Prorrata Generalizada costo SEN 0"}
    return ",".join(f'"{v.get(k, "")}"' for k in ORDER_FIELDS)


@pytest.fixture
def day(tmp_path, monkeypatch):
    rows = [order(1, "09:30:00", 20, "P. Disp. = 80,5 MW; origen: SITR"),
            order(2, "10:00:00", 60, "Fin SS"),                                      # no availability stated: the last one holds
            order(3, "11:00:00", 80, "P. Disp. = 80 MW; origen: Pronóstico"),         # at full availability: not a limit
            order(4, "09:00:00", 1, "P. Disp. = 90 MW; origen: SITR", plant="SAE_CRCA_ELROMERO")]
    folder = tmp_path / "instructions" / "2026-10"
    folder.mkdir(parents=True)
    (folder / "2026-10-20.csv.gz").write_bytes(gzip.compress("\n".join([",".join(ORDER_FIELDS), *rows]).encode()))
    monkeypatch.setattr(instructions, "RAW", tmp_path)
    return instructions.load("2026-10").set_index("hour")


def test_orders_become_hours(day):
    assert set(day.key) == {"ELROMERO"}                      # the battery's order is not the plant's
    assert day.loc[10, ["ordered_mw", "stated_available_mw", "limited_share"]].tolist() == [20, 80.5, 1]
    assert day.loc[11, ["ordered_mw", "stated_available_mw", "limited_share"]].tolist() == [60, 80.5, 1]
    assert day.loc[12, "limited_share"] == 0


def test_orders_expire(day):
    assert day.loc[13, "ordered_mw"] == 80
    assert day.loc[[9, 14, 24], "ordered_mw"].isna().all()   # before the first order, and two hours after the last


def test_reason_of_the_order(day):
    assert day.loc[10, "order_zone"] == "Prorrata Generalizada costo SEN 0"
    assert day.loc[[9, 14, 24], "order_zone"].eq("").all()
    zones = pd.Series(["Prorrata Generalizada costo SEN 0", "LT 500 kV Nueva Pan de Azúcar - Polpaico", "S/E Calama 220/110 kV",
                       "Consigna Máxima de Seguridad", "0", "", None])
    assert instructions.cause(zones).tolist() == ["system", "line", "line", "security", "other", "none", "none"]


def test_month_without_orders(tmp_path, monkeypatch):
    monkeypatch.setattr(instructions, "RAW", tmp_path)
    assert instructions.load("2026-10") is None
