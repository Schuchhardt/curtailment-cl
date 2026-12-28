# Protocol for improving the estimate under cloud (written before any result)

The control plants, which receive no curtailment orders, inject more at zero price than the estimate says (−2.16 % of capacity). The gap
nearly disappears when hours of the same cloudiness are compared, so the suspected cause is that the model reads high under cloud and low
under a clear sky. That is a hypothesis: the first step is to measure it, and a result against it is published too.

Every month up to November 2026 has already been seen in total. So the data is split by place and by time.

1. **Blocks.** Plants are grouped in squares of 0.5° by 0.5°, because neighbours share clouds. A block is for development when the CRC-32 of
   its text `lat:lon` (the floor of twice each coordinate) is even, and for the test when it is odd.
2. **Development:** development blocks, months 2025-04 to 2026-03. Diagnosis, ideas and choices use only this part.
3. **Test:** test blocks, months 2026-04 to 2026-11. Only the chosen version and version 2 run on it, **once**, and the result is published
   whatever it says. It is new for the choice, not pristine: totals of these months were known.
4. **Score to choose:** mean absolute error in unrestricted hours, % of capacity: (a) fleet of each zone, averaged over the four zones; (b) average
   plant. A candidate has to improve both. A month is always predicted from other months.
5. **Reported next to it, not used to choose:** bias by cloudiness, bias at midday, and control plants at zero price (gate 4). Choosing by
   gate 4 would be fitting the test.
6. **To replace version 2**, the chosen version must also improve (a) and (b) on the test part, and must not make the bias at midday
   worse there. Otherwise version 2 stays and the attempt is written down.
7. **No limit or gate changes.** Registry values never enter the estimate, and nothing is fitted on zero-price hours.
8. A correction learned from output can hide a real loss if it is flexible enough. So it may only depend on the sky and the sun, never on price,
   date or the registry, and it is learned on unrestricted hours alone.
9. Final test: December 2026, not yet published, for all plants.

## Diagnosis, development part (345 plants, 12 months)

The hypothesis holds. In unrestricted hours the estimate reads 6 to 7 % of capacity too high when the sky is 20 to 60 % clear, and about right
above 85 %. Hours at zero price show the same error at the same cloudiness, so it comes from the sky and not from the system. The ratio of real
to estimated output follows the same shape in Norte Chico, Centro and Sur, for trackers and fixed arrays, in the morning and the afternoon, and in
almost every month. Norte Grande has too few cloudy hours to tell (its few hours show no excess).

## Choices, frozen before opening the test part

Mean of the four zones and average plant, unrestricted hours, % of capacity. The curve is learned on half of the blocks and applied to the other half.
First block: 58 plants, one in six. Fewer plants make the fleet error larger.

| Candidate | Fleet MAE | Average plant MAE | Bias at 40 to 60 % clear | Decision |
|---|---|---|---|---|
| Version 2 | 5.84 | 7.36 | 6.71 | |
| Glass losses of diffuse light | 5.79 | 7.26 | 6.29 | Explains little |
| + shade between rows | 5.78 | 7.22 | 6.18 | Explains little |
| + efficiency at low light and of the inverter | 5.68 | 7.01 | 5.07 | About a quarter of the error |
| **One curve on the satellite irradiance, by clearness** | 5.31 | 6.53 | 1.06 | **Chosen** |
| Curve + glass losses and shade | 5.28 | 6.50 | 1.05 | Rejected: 0.03 does not pay for two more models |
| Curve + all physical losses | 5.42 | 6.49 | 0.22 | Rejected: worse fleet |
| Curve, weaker with a low sun | 5.32 | 6.57 | 1.41 | Rejected |
| Curve, direct and diffuse light split again | 5.29 | 6.52 | 0.76 | Rejected: no real gain |

On all 345 development plants: fleet 3.59 to 3.10, average plant 7.10 to 6.31, better in each zone. The two halves learn almost the same curve
(at 40 % clear: 0.62 and 0.64). The frozen one uses all development plants: see `CLOUD_FACTOR` in `config.py`.

Not used to choose: the control gap at zero price goes from −2.19 (−2.74 to −1.72) to 0.28 (−0.05 to 0.59), and that of plants in the registry from
7.5 to 9.3. By zone the control gap is not zero everywhere: Norte Chico reads 2.13 (1.17 to 3.16) and Sur −0.72 (−1.14 to −0.28).

Not tested: a mix with weather models in cloudy zones. The free quota of the source did not allow it; version 2 rejected it for the north.
