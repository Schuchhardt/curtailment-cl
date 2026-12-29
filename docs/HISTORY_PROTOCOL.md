# Protocol for the years before April 2025 (written before any result)

The satellite irradiance in use (Open-Meteo) starts in April 2025. Generation, prices and the curtailment registry go back to January 2022. NSRDB
(GOES full disc, version 4.0.0) covers Chile from 2018 to 2025. This protocol decides whether NSRDB can take the place of Open-Meteo for the
earlier years. It does not change the published model, which stays frozen until the December 2026 test.

## Step 1: the two satellites on the same months

1. **Period:** April to December 2025, the months both have. January to March are in neither comparison: that is a limit of this step.
2. **Plants:** 48 comparable plants, 12 for each zone. In each zone, 6 from development blocks and 6 from test blocks, as `CLOUD_PROTOCOL.md` defines
   them. In each group, the first 3 plants in the registry (or as many as there are) and then plants outside it, in the order of the MD5 of
   the plant id. Only plants with data in both April and December 2025.
3. **Same treatment.** Only the irradiance changes. NSRDB is read at the site nearest to the centre of the Open-Meteo cell, and its ten-minute values are
   averaged to the hour. Each plant is calibrated on its own other months, with these nine months only, in all versions.
4. **Versions:** (O) Open-Meteo with the cloud curve, as published. (A) NSRDB as it comes. (B) NSRDB with the same cloud curve. No curve is fitted here.
5. **Choice between A and B,** on development blocks: the lower mean absolute error, as the mean of the four zone fleets. If they are within 0.1, the one with the lower
   absolute bias of the fleet.
6. **Decision,** on test blocks, once, with the chosen version. Hours: unrestricted in O and with an estimate in both. % of capacity. NSRDB is accepted only if all hold:
   - a. Mean absolute error at most 0.5 above O: mean of the four zone fleets, and average plant.
   - b. Absolute bias at most 0.5 above O: fleet, and average plant.
   - c. Absolute bias at midday (hours 11 to 16) at most 0.5 above O: fleet, and average plant.
   - d. The fleet of each zone is within the limits of gate 1 (RMSE 11, MAE 7, bias 4).
   - e. The gap in registry hours differs from that of O by at most 5 %.
7. **Reported, not used to decide:** each zone, each month, error by clearness, and the gap of control plants at zero price.
8. If a condition fails, NSRDB is not used as it is. A correction learned for NSRDB would be another model, with its own protocol.

The 0.5 and the 5 % are judgement: about a fifth of the error of the national fleet, and a third of the tolerance of gate 3.

## Result of step 1 (28 December 2026; everything above was written before it)

**Accepted: version A, NSRDB as it comes.** On development blocks the mean error of the zone fleets was 4.30 for A and 4.40 for B; the difference, 0.106, is just
over the 0.1 of rule 5. On test blocks (23 plants, 19,747 unrestricted hours), % of capacity:

| Condition | Open-Meteo | NSRDB | Difference | Limit |
| --- | --- | --- | --- | --- |
| a. Mean absolute error, four zone fleets | 5.23 | 5.06 | -0.17 | +0.5 |
| a. Mean absolute error, average plant | 6.89 | 6.91 | +0.02 | +0.5 |
| b. Absolute bias, fleet | 1.76 | 1.95 | +0.19 | +0.5 |
| b. Absolute bias, average plant | 2.20 | 2.06 | -0.14 | +0.5 |
| c. Absolute bias at midday, fleet | 3.54 | 3.42 | -0.12 | +0.5 |
| c. Absolute bias at midday, average plant | 3.33 | 3.03 | -0.30 | +0.5 |
| d. Zone fleets within gate 1 | 4 of 4 | 4 of 4 | | 4 of 4 |
| e. Gap in registry hours, GWh | 589.8 | 590.5 | +0.1 % | ±5 % |

The centre is close to the limit of bias: 3.97 of 4 (3.29 with Open-Meteo). NSRDB has more direct and less diffuse light than Open-Meteo.

Departures from the protocol, both decided before any error was seen: PFV Guindo Santo (test, centre) has no estimate with nine months in any version and was
left out, so there are 47 plants; and the cell of PFV Chañares was taken from its exact position, not the rounded one.

## Step 2: January 2022 to March 2025 (rules written before any estimate for those months)

1. **A separate series.** It is computed on its own, with the published model, NSRDB as it comes and no cloud curve. Each month is calibrated on the other
   months of the history. Nothing published takes part, and nothing published changes.
2. **Sources:** generation and registry as published; prices from the operator's service from August 2024, and from its historic page before. A busbar
   of the historic page is accepted only if it equals the service in the days both have (15 to 31 July 2024): median difference at most 1 USD/MWh, and
   the same side of the 1 and 10 USD/MWh thresholds in at least 95 % of the hours. Another busbar is not used in its place: without a price, an hour has no price class.
3. **The same gates and the same limits** (`config.py`), on the whole history and on each year (2022, 2023, 2024, January to March 2025).
4. **Decision for each year.** It can be joined to the public series if gate 1 for the fleet and gate 3 are within their limits in that year. Otherwise it is reported
   as failed and not joined. The published series does not pass the monthly part of gate 1 either, so months outside the limits are listed, not hidden.
5. **Known limits, reported with the results:** today's plant catalogue (closed or renamed plants are missing), plants that grew during the period, one NSRDB
   software version for each year, and dispatch instructions that are missing on some dates.
6. Results are shown for each year before anything is published.

### Change to rule 2 (29 December 2026, before any gate was computed on the history)

The comparison of rule 2 cannot be made. The historic page ends on 14 July 2024 and the service starts on 15 July 2024: they have no day in common. In its place:

- The service gives the operator's own name of each busbar. A series of the historic page is accepted for a busbar if it has **exactly that name**.
- In months without that name, another spelling of the same busbar is accepted only if, in the hours when the page has both, it passes the limits of
  rule 2 against the accepted series (median difference at most 1 USD/MWh, same side of 1 and 10 USD/MWh in at least 95 % of the hours, at least 300 hours).
- Everything else has no price. That the page and the service publish the same quantity is therefore **assumed from the name, not verified with common days**.

### Result of step 2 (29 December 2026)

649 plants, 14.0 million plant-hours. Same limits as the published series (gate 1: RMSE 11, MAE 7, bias 4 % of capacity; gate 3: ±15 %).

| Period | Gate 1, fleet: MAE / bias | Months outside | Gate 2 | Gate 3: registry → physical, GWh | Ratio | Gate 4 | Joined (rule 4) |
|---|---|---|---|---|---|---|---|
| 2022 | 2.59 / 1.99 | none | pass | 587.6 → 783.6 | 1.334 | pass | **no** |
| 2023 | 2.30 / 1.22 | April | pass | 1,321.0 → 1,799.9 | 1.363 | pass | **no** |
| 2024 | 1.99 / 1.32 | none | pass | 2,987.2 → 3,145.4 | 1.053 | **fail** | yes |
| Jan–Mar 2025 | 3.18 / 2.67 | February | pass | 832.3 → 890.1 | 1.069 | **fail** | yes |
| Whole history | 2.46 / 1.73 | 2 of 39 | pass | 5,728.1 → 6,619.0 | 1.156 | **fail** | |

- Rule 4 does not ask for gate 4. In 2024 the placebo plants show −0.55 % of capacity (90 % interval −1.31 to −0.01), just outside zero. In January–March 2025 the
  curtailable plants show no measurable gap (−8.3 to 6.6): without gate 4, the zero-price hours without a registry entry of those periods cannot be read as curtailment.
- In 2022 and 2023, 160 of 196 GWh and 282 of 479 GWh of the excess come from hours where the registry notes less than 10 % of the available energy. The data do not say whether the registry is short or the estimate is high.
- PFV Bolero is missing: today's programme files link it to a busbar without price, the published series to another one. Found after the results, so the history was not computed again.
- February 2025 is outside the limits because of 25 and 26 February, the days of the national blackout: without them its MAE is 3.09 and its bias 2.74. The gate is reported with those days.
- After these results, the busbars of PFV Bolero and three small plants (1908, 2288, 2364) were fixed in `overrides.json` to those of the published series. The files of the history were made before that: building it again would add PFV Bolero and change the prices of the other three.
