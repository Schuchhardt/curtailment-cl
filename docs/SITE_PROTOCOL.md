# Protocol for wind and surroundings (written on 29 December 2026, before any result)

Two causes of low output that version 4 does not model:

- **Wind.** Trackers move to a flat or low position in strong wind. Sánchez Soler et al. (2026) measured 2.2 to 2.5 % of the year and up to 7.6 % in a
  month at one site in Atacama, whose tracker stowed above 40 km/h for ten minutes or at gusts of 50 km/h.
- **Surroundings.** Hills on the horizon, and trees or buildings next to a plant, hide a low sun.

Version 4 stays frozen and published. This work asks how large both effects are, how much of the unexplained gap they could account for, and whether a
candidate for a later version is worth testing.

## Data

- Wind: hourly mean at 10 m, NASA POWER, already in the dataset. Its cell is about 50 km wide and it has no gusts, so a weak result does not show that stow is rare.
- Terrain: Copernicus GLO-30 surface model. Trees: canopy height at 1 m, Meta and WRI. Buildings and outlines of solar plants: Overture Maps (OpenStreetMap among its sources).
- All are independent of price, dispatch and registry.

## Split

As in [CLOUD_PROTOCOL.md](CLOUD_PROTOCOL.md): development blocks, April 2025 to March 2026. Control plants with an odd id take no part in learning or choosing.
The test part of that protocol (test blocks, April to November 2026) has been opened once already. It is used here once more, for the chosen candidate only, and is
**not** new evidence. The only clean test is December 2026, next to version 4.

## Measuring, which changes no estimate

1. **Wind.** Error of the estimate in unrestricted hours by wind speed, comparing hours of the same plant, month and hour of day, so that season and time of day cancel.
   Trackers and fixed arrays apart. **Prediction: if it is stow, trackers lose output in strong wind and fixed arrays do not.** If both do, it is not stow.
2. **Horizon.** Error when the sun is above the astronomical horizon and below the terrain, against hours with the sun just above the terrain.
3. **Trees and buildings.** Share of the outline of the plant that they shade, by hour. Same comparison.
4. **Effect on the gap.** What each effect, measured in unrestricted hours, would explain in the zero-price hours without a registry entry. With a 90 % band.

## Candidates

- **W**: output of trackers multiplied by a factor that depends only on wind speed; never above 1 and never rising with wind.
- **H**: no direct light when the sun is under the terrain.
- **O**: direct light reduced by the share of the plant shaded by trees and buildings.
- Combinations of the ones that pass on their own.

## Rule to keep a candidate

On development plants, each month estimated from the others: mean absolute error improves for the fleet and for the average plant, by at least 0.05 % of capacity
in one of them, and neither the absolute bias nor the absolute bias at midday gets worse in either. For H and O, which touch few plants, the
same is required among the plants they touch, and nothing may get worse for the whole.

A candidate that fails is written down with its numbers. No limit, gate or hour class changes. The registry enters no estimate. Whatever is chosen is called a
candidate, not version 5, until December 2026 has been run.
