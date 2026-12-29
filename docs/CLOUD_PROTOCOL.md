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

## Amendment, with the test part still closed

`docs/MODEL_V4_PROTOCOL.md`, on the branch `claude/brave-bardeen-0bkg4g`, was written before this protocol and is stricter in two points. This work did
not know it when the curve was first frozen. The two sets of rules can be met together, so the stricter one is followed in each point:

- **The absolute bias and the bias at midday may not get worse**, for the fleet and for the average plant.
- **Half of the control plants takes no part in learning the curve:** those with an odd plant id (half B). The curve was learned again without them, on
  178 plants. No factor moves by more than 0.008. It replaces the first one in `config.py`. Each plant is still calibrated on its own other months.

The choice of the form of the curve was made before this, on scores that included half B. That cannot be undone.

Development part, % of capacity, unrestricted hours:

| | Version 2 | With the curve | Version 2, half B | With the curve, half B |
|---|---|---|---|---|
| Fleet MAE | 3.22 | 2.57 | 3.26 | 2.40 |
| Fleet bias | 1.94 | 1.22 | 2.08 | 1.28 |
| Fleet bias at midday | 2.69 | 1.47 | 2.35 | 1.17 |
| Average plant MAE | 7.10 | 6.31 | 7.25 | 6.41 |
| Average plant absolute bias | 2.14 | 1.48 | 2.23 | 1.54 |
| Average plant absolute bias at midday | 3.01 | 1.98 | 2.90 | 1.83 |
| April 2025, fleet bias | 5.15 | 4.77 | 4.45 | 3.95 |
| Control gap at zero price | −2.26 (−2.83 to −1.79) | 0.15 (−0.17 to 0.45) | −2.45 (−3.07 to −1.93) | −0.01 (−0.32 to 0.32) |

By zone, the control gap of half B includes zero in Norte Grande and Centro. It does not in Norte Chico (2.07, 1.28 to 3.30), where the curve makes it
worse (0.71 before), nor in Sur (−0.64, −1.15 to −0.05).

**April 2025 stays outside the limit of gate 1 on development plants.** The curve is not expected to make gate 1 pass.

**Edge of the data.** April 2025 is calibrated with later months only. Months May to October 2025 of 81 development plants were calibrated again
that way, with version 2: the bias goes from 0.66 to 1.00 and the MAE from 2.29 to 3.06. The bias rises in May (1.93 to 3.28) and June (1.03 to 1.52)
and falls in July to October. So the edge makes the estimate less accurate and may be part of April, but it does not always push upwards.

## Rule for the test part, written before opening it

On the test blocks, April to November 2026, on the same hours for both versions (unrestricted in version 2), the curve replaces version 2 only if:

1. MAE improves: mean of the four zone fleets, and average plant.
2. Absolute bias does not get worse: fleet, and average plant.
3. Absolute bias at midday (hours 11 to 16) does not get worse: fleet, and average plant.

Any failure keeps version 2. The control gap is reported, all controls and half B, and does not decide.

## Result on the test part, opened once

378 plants, April to November 2026, % of capacity. **All six conditions are met, so the curve replaces version 2.**

| | Before | With the curve |
|---|---|---|
| 1. MAE, mean of the four zones | 3.83 | 3.04 |
| 1. MAE, average plant | 6.97 | 5.94 |
| 2. Absolute bias, fleet | 2.07 | 1.59 |
| 2. Absolute bias, average plant | 2.29 | 1.44 |
| 3. Absolute bias at midday, fleet | 3.05 | 2.27 |
| 3. Absolute bias at midday, average plant | 2.92 | 1.90 |
| MAE by zone: Norte Grande, Norte Chico, Centro, Sur | 3.71, 4.27, 3.41, 3.93 | 3.47, 3.80, 2.31, 2.59 |
| Control gap, all | −2.31 (−3.04 to −1.50) | −0.93 (−1.28 to −0.40) |
| Control gap, half B | −2.02 (−2.83 to −1.30) | −0.64 (−1.04 to −0.17) |

**The control gap is smaller and still not zero on this part.** It is due to Centro (−1.35, −1.78 to −0.74); the other three zones include zero.

Whole dataset, 723 plants and 20 months: gate 1 fails (April 2025, bias 4.94; it was 4.82), gates 2 and 3 pass, gate 4 passes. The pass of gate 4 is on
data that includes the development part, where the control gap is near zero, so it is weaker evidence than the test part. No difference is called
curtailment. The final test, with nothing left to choose, is December 2026.
