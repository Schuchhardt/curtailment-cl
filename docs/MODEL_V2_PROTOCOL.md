# Protocol for improving the model (written before any v2 result)

Version 1 fails gates 1, 2 and 4. Improving a model after seeing where it fails can turn into fitting the test, so the rules come first.

1. **Development months:** 2025-04 to 2026-03. Every choice (physics, parameters, calibration window) is made on them alone.
2. **Test months:** 2026-04 to 2026-11. No candidate is compared on them. The chosen version runs on them **once**, and that result is
   published whatever it says. They are not pristine: the v1 gate results of these months were already known, as monthly totals.
3. **Selection score:** mean absolute error over unrestricted hours, as a share of capacity, for the fleet and for the average plant.
   Every month is predicted from the other months only. A candidate must improve both numbers to be kept.
4. **Second look, not used to choose:** plants outside the registry (small, no curtailment orders) in zero-price hours. Those are the hours
   the project is about, and there these plants should deliver what the model says.
5. **Limits do not move:** 11 % RMSE, 7 % MAE and 4 % bias in gates 1 and 2, 15 % in gate 3, and the gate 4 conditions as written in v1.
6. **Registry values never enter the estimate.** As in v1, the registry only marks which hours are free of instructions.
7. **Gate 2** compares an upper envelope (95 % quantile of real output) with a central estimate, so a gap is expected even if both are right.
   v2 compares like with like: the same 95 % envelope fitted to the output and to the physical estimate, with the same limits. The v1
   version of the gate stays in the report.
8. Rejected candidates are listed next to the accepted ones.

## Choices, frozen before opening the test months

Scores on development months, % of capacity. Lines are cumulative inside the first block.

| Candidate | Fleet MAE | Average plant MAE | Decision |
|---|---|---|---|
| Version 1 | 3.83 | 7.82 | |
| Ten-minute steps with the inverter limit in each step | 3.89 | 8.09 | Kept only together with the next two: it makes shifts exact |
| + time shift of up to 20 minutes per plant | 3.11 | 7.51 | Kept |
| + ground cover ratio, tracker limit and tilt per plant | 3.26 | 7.00 | Kept |
| + near months weigh more (two-month memory) | 3.00 | 6.53 | **Kept: this is version 2** |
| One time shift for all plants, 10 minutes | 4.00 | 7.91 | Rejected |
| Wind reduced to module height | 3.03 | 6.52 | Rejected: no gain |
| Satellite mixed with four weather models (75, 50, 25, 0 % satellite) | 3.04, 3.00, 3.11, 3.23 | 6.50, 6.56, 6.85, 7.17 | Rejected: never better in both |
| Satellite mixed half and half with ARPEGE, or with ECMWF | 3.08, 2.96 | 6.73, 6.55 | Rejected |

Memories of 1, 1.5 and 3 months scored within 0.1 of two months. The shift may not reach one hour, and a test checks that a one-hour clock
error is still caught.

Checked and left alone:

- **Limits declared by the plants** (`limitaciones-transmision`) cover 44 of the 1,752 hours in which the model reads over 25 % too high.
- **Hours with one quarter at zero price** are not worse than the rest, so the hour classes stay.
- **What is left of the bias** comes from about 4 % of hours in which a plant gives far less than the sun allows; the median error is close to
  zero. Leaving those hours out would make gate 1 pass, and it would also remove real events, so they stay in.
- **April 2025** reads high in 88 % of plants, with any irradiance source. No cause found.

Complete pipeline on the development months:

| | Version 1 | Version 2 |
|---|---|---|
| Gate 1: RMSE, MAE, bias | 4.96, 3.63, 1.08 | 4.47, 3.12, 1.68 |
| Gate 1: months outside the limit | 1 (January 2026) | 1 (April 2025) |
| Plants inside the limits alone | 38 of 96 | 53 of 95 |
| Gate 2 as in version 1: MAE, bias | 7.55, 5.92 | 6.67, 3.74 |
| Gate 2 like with like: MAE, bias | | 4.86, −2.45 |
| Gate 3: ratio | 0.894 | 0.990 |
| Gate 4: control plants (must include zero) | −1.26 [−1.73, −0.84] | −1.11 [−1.63, −0.68] |
| Second look: control plants at zero price, mean error and MAE | −1.58, 12.5 | 0.25, 11.0 |

## Test months, April to November 2026: run once

| | Version 1 | Version 2 |
|---|---|---|
| Gate 1: RMSE, MAE, bias | 4.80, 3.57, 2.01 | 4.58, 3.32, 2.18 |
| Gate 1: months outside the limit | none | 1: August 2026, bias 4.07 |
| Plants inside the limits alone | 34 of 101 | 46 of 101 |
| Median plant MAE | 7.82 | 6.89 |
| Gate 2 as in version 1: MAE, bias | 8.86, 7.85 | 8.27, 7.08 |
| Gate 2 like with like: MAE, bias | | 4.55, −1.34 |
| Gate 3: ratio | 1.112 | 1.100 |
| Control plants at zero price: mean error and MAE | 2.41, 11.27 | 4.12, 10.08 |

**Reading.** Version 2 is closer hour by hour and plant by plant, on months it was not chosen on. It is not less biased: it reads slightly
higher, and at midday clearly higher. Over the 20 months gates 2 and 3 pass, and gates 1 and 4 do not.

These months are now used. The next change to the model has to be tested on months not published yet, from December 2026 on.
