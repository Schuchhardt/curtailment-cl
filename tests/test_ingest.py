import datetime as dt

import numpy as np
import openpyxl
import pandas as pd
import pytest

from curtailment_cl.ingest import parse


def test_generation_csv_decimal_commas(tmp_path):
    hours = [f"Hora {h}" for h in range(1, 25)]
    solar = ["0"] * 24
    solar[11], solar[12], solar[13] = "1.234,5", "0,75", ""
    f = tmp_path / "g.csv"
    f.write_text("\n".join([";".join(["Año", "Fecha", "Tipo", "Llave", *hours]),
                            ";".join(["2026", "2026-01-02 00:00:00", "Solar", "PFV UNO", *solar]),
                            ";".join(["2026", "2026-01-02 00:00:00", "Eólica", "PE DOS", *["9"] * 24])]), encoding="utf-8-sig")
    g = parse.read_generation(f)
    assert list(g) == ["PFV UNO"]
    v = g["PFV UNO"]["2026-01-02"]
    assert len(v) == 24 and v[11:14] == [1234.5, 0.75, 0.0]


def test_registry_repeated_empty_day_and_spelling_change(tmp_path):
    wb = openpyxl.Workbook()
    wb.active.title = "Resumen"
    s = wb.create_sheet("DiarioHorario Solar")

    def block(day, name, value):
        s.append([None, dt.datetime(2026, 9, day)])
        s.append([None, "Central/Hora", *range(1, 25)])
        s.append([None, name, *[value if h in (12, 13) else None for h in range(1, 25)]])
        s.append([])
    block(1, "PFV Peñón del Sol", 7.5)
    block(2, "PFV PEÑON-DEL SOL", 3)       # spelling changes from one day to the next
    block(1, "PFV Peñón del Sol", None)    # first day again, empty
    f = tmp_path / "r.xlsx"
    wb.save(f)
    r = parse.read_registry(f)
    assert list(r) == ["PENONDELSOL"]
    assert set(r["PENONDELSOL"]) == {"2026-09-01", "2026-09-02"}
    assert r["PENONDELSOL"]["2026-09-01"][10:14] == [0, 7.5, 7.5, 0]
    assert sum(r["PENONDELSOL"]["2026-09-02"]) == 6


@pytest.mark.parametrize("a, b", [("PFV SAN ANDRES", "San Andrés (Solar)"), ("PMGD PFV El Águila-2", "EL_AGUILA_2_SOLAR"),
                                  ("PFV BOLERO", "BOLERO-U1_SOLAR")])
def test_key_matches_spellings(a, b):
    assert parse.key(a) == parse.key(b)


def test_key_keeps_different_plants_apart():
    assert parse.key("PFV ANDES SOLAR 2A") != parse.key("PFV ANDES SOLAR 2B")


def test_link_names():
    p = pd.DataFrame({"plant_id": [900001, 900002], "name": ["PFV UNO", "PFV DOS"]})
    r = parse.link_names(p, ["Uno (Solar)", "PMGD PFV TRES"], {"UNO": {}}, {900001: ("", "", "Cardones220")})
    assert r.iloc[0].to_list() == ["Uno (Solar)", "UNO", "Cardones220"]
    assert r.iloc[1].isna().all()
    bolero = pd.DataFrame({"plant_id": [456], "name": ["PFV BOLERO"]})
    assert parse.link_names(bolero, ["PFV BOLERO"], {}, {456: ("", "", "Laberinto220")}).busbar[0] == "Bolero033"
    with pytest.raises(ValueError, match="ambiguous"):
        parse.link_names(p, ["UNO", "PFV UNO"], {}, {})


@pytest.mark.parametrize("day, hour, utc", [
    ("2026-04-04", 24, "2026-04-05 03:00"),   # last day at UTC-3
    ("2026-04-05", 1, "2026-04-05 05:00"),    # first day at UTC-4: the repeated local hour has no row in the source
    ("2026-09-05", 24, "2026-09-06 04:00"),   # last day at UTC-4
    ("2026-09-06", 13, "2026-09-06 16:00"),   # first day at UTC-3
    ("2026-07-01", 1, "2026-07-01 05:00"), ("2026-12-31", 24, "2027-01-01 03:00")])
def test_interval_end_utc(day, hour, utc):
    assert parse.interval_end_utc([day])[hour - 1] == np.datetime64(utc)


def test_interval_end_utc_across_changes():
    april = pd.Series(parse.interval_end_utc(["2026-04-04", "2026-04-05"]))
    assert len(april) == 48 and april.is_monotonic_increasing and april.is_unique
    # In September hour 1 does not exist on the wall clock: it falls on hour 24 of the day before, and the build drops it
    september = pd.Series(parse.interval_end_utc(["2026-09-05", "2026-09-06"]))
    assert september.duplicated().sum() == 1 and september[24] == september[23]
