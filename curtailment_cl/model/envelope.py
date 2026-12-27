"""Estimator B: upper envelope of the plant's own output against solar geometry. Uses no irradiance."""
import warnings

import numpy as np
import pandas as pd
import pvlib
import statsmodels.api as sm


def geometry(sun, index):
    cz = np.cos(np.radians(sun.apparent_zenith)).clip(lower=0)
    pm = (sun.azimuth > 180).astype(float)
    decl = pvlib.solarposition.declination_spencer71(index.dayofyear)
    s = np.sqrt(cz)
    return pd.DataFrame({"s": s, "c": cz, "c2": cz**2, "c3": cz**3, "s_pm": s * pm, "c_pm": cz * pm,
                         "s_d": s * decl, "c_d": cz * decl, "s_d2": s * decl**2}, index=index)


def envelope(y, X, train, test, cap, q=0.95):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        fit = sm.QuantReg(y[train], X[train]).fit(q=q, max_iter=2000)
    return fit.predict(X[test]).clip(0, cap)
