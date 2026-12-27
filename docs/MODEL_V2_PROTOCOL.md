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
