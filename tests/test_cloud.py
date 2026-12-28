import numpy as np
import pandas as pd

from curtailment_cl.config import CLOUD_CLEARNESS, CLOUD_FACTOR
from curtailment_cl.model.physics import clear_sky_ghi, under_cloud

INDEX = pd.date_range("2025-10-01 12:00", periods=10, freq="h")
PLACE = -33.5, -70.7


def sky(clearness):
    ghi = clear_sky_ghi(INDEX, *PLACE) * clearness
    return pd.DataFrame({"ghi": ghi, "dni": ghi * 0.5, "dhi": ghi * 0.6, "price_usd_mwh": 0.0}, INDEX)


def test_a_clear_sky_is_left_alone():
    pd.testing.assert_frame_equal(under_cloud(sky(1.05), *PLACE), sky(1.05))


def test_each_knot_gives_its_factor():
    up = clear_sky_ghi(INDEX, *PLACE) > 10
    for clearness, factor in zip(CLOUD_CLEARNESS, CLOUD_FACTOR):
        a, b = sky(clearness), under_cloud(sky(clearness), *PLACE)
        for c in ("ghi", "dni", "dhi"):
            np.testing.assert_allclose(b[c][up], a[c][up] * factor)


def test_more_sun_never_gives_less():
    kept = np.interp(x := np.linspace(0, 1.3, 200), CLOUD_CLEARNESS, CLOUD_FACTOR) * x
    assert (np.diff(kept) > 0).all() and max(CLOUD_FACTOR) == 1


def test_price_plays_no_part():
    d = sky(0.5)
    a, b = under_cloud(d, *PLACE), under_cloud(d.assign(price_usd_mwh=200.0), *PLACE)
    pd.testing.assert_series_equal(a.ghi, b.ghi)
