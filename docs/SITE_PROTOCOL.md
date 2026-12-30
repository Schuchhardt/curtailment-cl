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

## Added on 29 December, after the first wind measurement

- **Gusts.** The first measurement, with NASA POWER, showed no difference between trackers and fixed arrays. That source has no gusts, so hourly gusts from ERA5
  (0.25°, read from the open Open-Meteo archive) were added and the same comparison was repeated.
- **A pattern seen after splitting by zone, not predicted.** With gusts, development trackers of the whole country show nothing, but the 17 of Norte Grande lose 4.7 % of capacity
  [2.1 to 8.7] at gusts of 10 to 12.5 m/s and 7.7 % [3.9 to 12.6] above, on 28 and 7 days. A split made after seeing the pooled result proves nothing by itself.
- **Confirmation, fixed before looking.** Trackers of Norte Grande in *test* blocks, whose response to wind has not been looked at, all published months. Confirmed if the loss
  at gusts above 10 m/s, against hours of the same plant, month and hour of day with gusts under 8 m/s, is above zero with its 90 % band (days resampled). Norte Chico, Centro and Sur are reported next to it.
- If confirmed, it is used only to say how much of the gap wind may explain. A correction for one zone was not among the candidates, so it is not one.

## Added on 29 December, after the first three candidates

On 176 development plants **H, O and H+O all fail the rule**. H lowers the error (average plant 6.161 to 6.108 %, fleet 3.242 to 3.231 %) and the bias, but the bias at midday grows from
1.923 to 1.955 % and from 2.424 to 2.446 %. O changes nothing overall and is worse among the plants with most trees. W had no basis for the whole country and was not built.

Midday changes because the plant is calibrated again: once the hidden hours stop pulling the fit down, the fit rises everywhere. One more candidate follows from that, and is
declared here before running it:

- **L**: the plant is calibrated exactly as in version 4. Only then is direct light taken out of the ten-minute steps when the sun is under the terrain. No other hour can change.

Same rule, same plants. It was designed after seeing H fail, on the same development data, so passing here is weaker evidence than a first attempt. If it passes, it runs
once on the test blocks from April to November 2026. If it fails there, the matter ends. If it passes, it goes to December 2026 next to version 4, which stays published.

## Result, 29 December

**L fails too.** It moves 4.7 % of the hours; in them the error falls from 4.31 to 3.75 % and the bias from 2.26 to −0.17 %. Over all hours the average plant goes from 6.161 to
6.137 % and the fleet from 3.242 to 3.221 %: 0.024 and 0.021, under the 0.05 that the rule asks. The bias does not get worse.

- **No candidate is adopted. Version 4 does not change** and goes alone to December 2026.
- The estimates of the candidates were not run on the test blocks. Unrestricted hours of those blocks were read for the wind confirmation, as declared above.
- The confirmation of wind passed by a small margin: trackers of Norte Grande lose 1.7 % of capacity (0.1 to 3.0) at gusts above 36 km/h. The four fixed plants there lose as well (7.6 %, 2.1 to 12.3), so by
  the prediction written above the loss cannot be put down to stow with certainty.
- Of the 377 GWh of the gap without a registry entry, wind may explain 6.7 GWh (3.2 to 9.9) and hills 0.2.

All figures: `web/public/research.json`. Full report, in Spanish: [INVESTIGACION.md](INVESTIGACION.md).

**Note of 30 December 2026.** One of the 41 plants, PFV Sol del Desierto, shares its connection with a battery and is left out since release v1.2: the published gap went from 377 to
361 GWh. The figures here are those of the study as it was made.
