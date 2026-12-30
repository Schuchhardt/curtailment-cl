"""Every threshold used by the pipeline. Declared here so that none is tuned silently."""
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"
TZ = "America/Santiago"
ZONES = {"norte_grande": ("Arica y Parinacota", "Tarapacá", "Antofagasta"), "norte_chico": ("Atacama", "Coquimbo"),
         "centro": ("Valparaíso", "Metropolitana", "O’Higgins", "Maule"), "sur": ("Ñuble", "Biobío", "Araucanía", "Los Ríos")}

# Physics (textbook values, shared by all plants)
GAMMA, ALBEDO, STEPS = -0.0036, 0.25, 6     # STEPS: ten-minute steps in one hour
# Designs tried for each plant: (ground cover ratio, largest angle) of a tracker, (tilt,) of a fixed array facing north
SHAPES = {"tracker": [(g, a) for g in (0.25, 0.35, 0.5) for a in (50, 55, 60)], "fixed": [(10,), (20,), (30,)]}
SHIFTS = (-20, -10, 0, 10, 20)              # minutes
RATIOS = np.geomspace(0.6, 3.2, 57)         # MW of DC per MW of inverter
# The satellite sees more sun than arrives under cloud. Share of its irradiance that is kept, by clearness (its GHI over a clear-sky GHI).
# One curve for the whole country, learned in docs/CLOUD_PROTOCOL.md from unrestricted hours of development plants
CLOUD_CLEARNESS, CLOUD_FACTOR = (0.2, 0.4, 0.55, 0.7, 0.85, 1.0), (0.581, 0.634, 0.789, 0.893, 0.994, 1.0)
MONTHS_MEMORY = 2                           # a month this many months away weighs 1/e when a plant is calibrated

TEST_MONTH = "2026-12"    # the month kept to test the frozen model: docs/DECEMBER_2026_PROTOCOL.md

# Hour classes
DAY_GHI = 50              # W/m2
PRICE_FREE = 10           # USD/MWh; above it, with no registry entry, an hour counts as unrestricted
START = "2025-04"         # first month with satellite irradiance over the area
PRICE_ZERO = 1            # USD/MWh; at or below it, price is treated as zero
MIN_TRAIN_HOURS = 150
REDUCED_DAYS, REDUCED_RATIO = 15, 0.75   # partial outage: 15-day max output below 75 % of 15-day max estimate

# Dispatch instructions: an order limits a plant when it is under this share of the available power it states, and at least
# this many MW under it. It stops counting when no newer order arrives in ORDER_TTL minutes.
ORDER_BELOW, ORDER_MARGIN_MW, ORDER_TTL = 0.95, 1.0, 120
# Notices of works and limitations: how many months back one that is still in force may have been created
NOTICE_MONTHS = 3
# Busbar south of the lines that leave the north. Its price against the plant's own tells a full line from a system-wide surplus
SOUTH_BUSBAR, NORTH_OF = "POLPAICO______500", -32      # the comparison is for plants north of this latitude

# Gate 1: Norma Tecnica (CNE), art. 2-93, 48 h solar forecast limits, % of capacity
LIMITS = {"rmse": 11.0, "mae": 7.0, "bias": 4.0}
FLEET_SHARE = 0.25  # fleet scores use hours when at least this share of capacity is unrestricted
# Gate 3: tolerance of the fleet total against the registry, same hours
GATE3_TOLERANCE = 0.15
