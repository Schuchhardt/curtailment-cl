"""Every threshold used by the pipeline. Declared here so that none is tuned silently."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"
TZ = "America/Santiago"
REGIONS = ("Antofagasta", "Atacama")

# Physics (textbook values, shared by all plants)
MAX_ANGLE, GCR, GAMMA, ALBEDO, FIXED_TILT = 55, 0.35, -0.0036, 0.25, 20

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

# Gate 1: Norma Tecnica (CNE), art. 2-93, 48 h solar forecast limits, % of capacity
LIMITS = {"rmse": 11.0, "mae": 7.0, "bias": 4.0}
FLEET_SHARE = 0.25  # fleet scores use hours when at least this share of capacity is unrestricted
# Gate 3: tolerance of the fleet total against the registry, same hours
GATE3_TOLERANCE = 0.15
