# Protocol for aerosols and water vapour under a clear sky (written on 31 December 2026, before any result)

The question: how much of the error of version 4 under a clear sky comes from aerosols, how much from water vapour, whether it is in the light or in dust on the panels, and how much of the unexplained gap it could account for.

This is a measurement. **It changes no estimate, limit, gate, hour class or published figure.** Version 4 stays frozen.

## The December 2026 test is not touched

- That test has not been run. Its data should appear around 20 January 2027. This study uses release v1.2, which ends in November 2026, and drops weather after 1 December 2026 (03:00 UTC, the end of November in Chile).
- [SKY_PROTOCOL.md](SKY_PROTOCOL.md) left any correction for after that test. Nothing here is adopted, and no candidate is frozen. Question 6 says only whether a correction deserves its own protocol.
- Whatever it says, December is run with version 4 as [DECEMBER_2026_PROTOCOL.md](DECEMBER_2026_PROTOCOL.md) states. Its result is not explained with this study unless both figures are shown.
- Rule 12 of that protocol holds: question 6 uses development blocks only, without control plants of odd id, and takes no price, date or registry entry as an input.

## What was already known

From SKY_PROTOCOL.md, question 6: under a clear sky, the highest third of aerosol against the lowest gives +0.97 and +0.72 points of capacity (test and development blocks), and that of water vapour +0.82 and +0.96. The two tend to rise together and
were not told apart. Temperature gave −0.4 and −0.3. All the months and blocks have been seen, so the two parts are a repetition and not a clean test.

## Definitions

- **Hours**: clearness over 0.85, zenith under 80°, price class `unrestricted`. Blocks (test and development), clearness and error (estimate minus output, % of observed capacity) as in SKY_PROTOCOL.md.
- **Aerosol**: optical depth at 550 nm of CAMS. **Water vapour**: total column of ERA5, mm. **Temperature** and **cloud cover**: ERA5. Mean of both ends of the hour. All from the open Open-Meteo archive.
- **Within group**: every variable minus its mean over the same plant, month and hour of day. Groups with at least 6 hours.
- **Slope**: least squares on the within-group values. Given per 0.1 of optical depth and per 10 mm of water. **Bands**: 90 %, days resampled together, 1,000 draws.
- **Holds**: the band excludes zero in both parts, with the same sign.

## Questions, and what would answer each

1. **Does each have its own effect?** Error on aerosol, water vapour and temperature together, for the country and each zone. **Prediction:** both slopes are positive and both hold for the country. Next to it, each one alone.
2. **Is water vapour a mark of thin cloud?** The same regression only in hours with ERA5 cover under 20 %. An effect that no longer holds there is reported as not told apart from cloud.
3. **Is it in the satellite irradiance?** No plant takes part. GHI and DNI of Open-Meteo over those of NSRDB, in logarithm, at the same cells, April to December 2025, hours in which both have clearness over 0.85, on aerosol and water vapour within cell, month and hour.
   **Prediction:** the ratio rises with aerosol, more in DNI than in GHI, because Open-Meteo splits the light with a formula that does not know the aerosol. The response of each product on its own is reported too. There is one part here, so it holds if the band excludes zero.
4. **Light, or dust on the panels?** Mean optical depth of the previous seven days is added to question 1, with the rain of those seven days. Dust that settled outlasts the air that brought it. If the slope of the hour itself holds with them in, there is an effect in the
   light. If that of the previous days holds, dust on the panels, or something else that lasts days, is part of it. No prediction.
   Trackers and fixed arrays are shown apart. **Prediction:** more effect of aerosol on trackers, which live more on direct light.
5. **What it means for the gap.** Zero-price hours under a clear sky without an entry, of the comparable plants in the registry (361 GWh in all hours). The slopes are learned as a share of the estimate, by regressing the error on the estimate times each variable, on unrestricted hours
   of all plants. They are applied to the difference between aerosol and vapour in each zero-price hour and their mean in the clear unrestricted hours of the same plant, weighted by estimate, because the calibration already absorbs that mean. In GWh, with a band, for
   each variable. The same for the control plants.
6. **Would a correction pay?** Estimate times 1 minus slope times (variable minus the mean of the plant), slopes as in question 5, clear hours only. Learned on one half of the development blocks and applied to the other. Halves by the CRC-32 of the text `half:lat:lon`. Each plant is
   scaled again so that its total in unrestricted hours is the same as before; designs are not fitted again. Scores over all unrestricted hours with the zenith under 80°, for the fleet of these plants and the average plant: mean absolute error, absolute bias, absolute bias at hours 11 to 16.
   **It deserves a protocol of its own if** the mean absolute error of the average plant improves by at least 0.10 points, that of the fleet does not get worse, and neither bias gets worse by more than 0.01 for either. The limit of 0.10 was chosen now: 0.03 was rejected in
   CLOUD_PROTOCOL.md as too little for a second model. Aerosol alone and water vapour alone are reported next to both together, and do not decide.

All of it was chosen at once. A pattern that shows up later is written down as not predicted. The result is published whatever it says.

## Amendment of 31 December 2026: the halves of question 6

The rule for the halves does not split anything: CRC-32 is linear, so the text `half:` in front flips the last bit of every block of the same length, and all the development blocks fall on one side. Seen when the first run left the estimate as it was
(no slope on one side, nothing applied on the other), so no score of a correction had been seen. The slopes of all these plants together had: 1.2 % of the estimate per 0.1 of optical depth and 2.0 % per 10 mm. The half is now the second-to-last bit of the CRC-32 of the block: 22 and 14 blocks,
121 and 59 plants. Nothing else changes.

## Result, 31 December 2026 (the questions and rules above were written before it)

Full report, in Spanish: [INVESTIGACION_AEROSOLES.md](INVESTIGACION_AEROSOLES.md). Nothing published changes. Two figures are test and development blocks; units are % of capacity.

1. **Each has its own effect; the prediction holds.** Aerosol 0.73 (0.49 to 1.01) and 0.58 (0.31 to 0.82) per 0.1 of optical depth; water vapour 0.85 (0.52 to 1.19) and 1.05 (0.69 to 1.40) per 10 mm. Alone they gave 0.91 and 0.77, and 1.07 and 1.23.
   By zone, aerosol holds in Norte Grande, Centro and Sur, and vapour in Norte Chico and Centro.
2. **Water vapour is in part a mark of thin cloud.** With ERA5 cover under 20 % it falls by about a third and still holds: 0.51 (0.16 to 0.87) and 0.75 (0.34 to 1.19). Aerosol: 0.71 and 0.32, holds. In neither northern zone does either hold under that filter.
3. **The prediction holds for direct light and fails for GHI.** Open-Meteo over NSRDB per 0.1 of optical depth: DNI +1.56 % (1.09 to 2.08), GHI −0.38 % (−0.56 to −0.24). Per 10 mm: DNI +2.51 % (1.87 to 3.15), GHI 0.07 % (−0.11 to 0.27).
4. **There is an effect in the light, and something that lasts days.** With the previous week in, the slope of the hour holds (0.79 and 0.64) and that of the week does too (0.99 and 0.79). Rain shows nothing, so dust is not confirmed.
   Aerosol weighs more on trackers (0.77 and 0.63) than on fixed arrays (0.44 and 0.26), with bands that overlap.
5. **The gap.** Both would explain 7.9 GWh (5.9 to 9.8) of 361: aerosol 1.7 (1.1 to 2.3) and vapour 6.2 (4.1 to 8.1). For the control plants 9.5 (5.2 to 13.3) of 82.
6. **A correction does not pay.** Mean absolute error of the average plant from 7.094 to 7.056, against the 0.10 that was asked, and the bias at midday gets worse: 3.462 to 3.493 for the fleet and 1.873 to 1.918 for the average plant. No protocol of its own.

**Seen afterwards, not predicted.** Under a clear sky the direct light of Open-Meteo adds up to 16 % less than that of NSRDB (30 % with the sun under 20°, 12 % over 40°), with GHI within 1 %. Neither is a ground measurement.
