import json
import socket
from pathlib import Path

import numpy as np
import pandas as pd
import pvlib
import pytest

from curtailment_cl import dataset, gates
from curtailment_cl.model.physics import candidates, output, sun_position

FIXTURES = Path(__file__).resolve().parent.parent / "fixtures"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    def refuse(*a, **k):
        raise AssertionError("tests must not use the network")
    monkeypatch.setattr(socket.socket, "connect", refuse)


@pytest.fixture(scope="session")
def expected():
    return json.loads((FIXTURES / "expected.json").read_text())


@pytest.fixture(scope="session")
def sample():
    """The frozen sample: (hourly, plants)."""
    return dataset.read(FIXTURES)


@pytest.fixture(scope="session")
def joined(sample):
    return gates.join(*sample)


@pytest.fixture(scope="session")
def clean(joined):
    """The frozen sample with outputs replaced by what a good model would see: real sun, prices, hours and plants, small
    known errors. Gates 1 to 3 pass here by construction, so that a failure after an injected fault is the fault's."""
    d = joined.copy()
    noise = np.random.default_rng(0).normal(0, 0.02, (2, len(d))) * d.cap.values
    low = np.where(d.status == "registry", 0.4, 1.0)
    d["injected_mwh"] = (d.available_mwh * low + noise[0]).clip(lower=0)
    d["registry_mwh"] = np.where(d.status == "registry", d.available_mwh * 0.6, d.registry_mwh * 0)
    d["model_envelope_mwh"] = d.available_mwh
    d["envelope_mwh"] = (d.available_mwh + noise[1]).clip(lower=0)
    return d


@pytest.fixture(scope="session")
def plant():
    """A made-up tracker plant, 50 MW inverter and 65 MW DC, five months, some cloudy days: (d, sun, candidates).
    `d` has the columns that estimate() and classify() read."""
    lat, lon, cap, dc = -26.0, -70.0, 50.0, 65.0
    end = pd.date_range("2026-01-01 04:00", "2026-06-01 03:00", freq="h")
    sky = pvlib.location.Location(lat, lon, altitude=1200).get_clearsky(
        (end - pd.Timedelta("30min")).tz_localize("UTC"), linke_turbidity=2.5).set_axis(end)
    local = end - pd.Timedelta("3h30min")
    d = pd.DataFrame({"date": local.strftime("%Y-%m-%d"), "hour": local.hour + 1, "ghi": sky.ghi, "dni": sky.dni,
                      "dhi": sky.dhi, "T2M": 18.0, "WS10M": 3.0, "price_usd_mwh": 50.0, "registry_mwh": 0.0}, index=end)
    cloudy = d.date.isin(d.date.unique()[::6])
    d.loc[cloudy, "dni"] *= 0.3
    d.loc[cloudy, "ghi"] *= 0.6
    sun = sun_position(end, lat, lon)
    units = candidates(d, lat, lon)
    d["injected_mwh"] = cap * output(units["tracker", (0.35, 55), 0], dc / cap)
    return d, sun, units
