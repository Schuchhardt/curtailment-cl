# Protocol for the December 2026 test

Written on 29 December 2026, before the generation, prices and registry of that month were complete or had been read by this project. It
puts in one place the rules for this test that were spread over [MODEL_V4_PROTOCOL.md](MODEL_V4_PROTOCOL.md) (M) and
[CLOUD_PROTOCOL.md](CLOUD_PROTOCOL.md) (C). What is new here is marked **new**.

It is not a rule for the test part of the cloud curve. That part was opened on 28 December under the amendment in C, which had already
joined the two protocols: C's blocks, M's bias conditions and M's reserved controls. Its result stands.

## What is tested

1. **Model version 4, frozen** (M, C). No change to physics, cloud curve, designs, thresholds or hour classes. An error in the data of a plant
   (position, busbar) found before the result is known may be corrected, with its source written down. After it, nothing is corrected for this test.
2. **All plants, December 2026, once** (C). The result is published whatever it says (M). If a run stops halfway or a source file is
   incomplete, it is run again, and the reason is noted.
3. **New: how December is calibrated.** From the other months, as always. They are all earlier, so December is at the edge of the data, as April 2025 was.
   In C, calibrating from one side raised the mean error. This is stated now so that it is not used later as an excuse.

## What decides

4. **The four gates, with their limits, on December alone** (limits: M). Gate 1: RMSE 11, MAE 7, bias 4. Gate 2: MAE 7, bias 4. Gate 3: 15 %. Gate 4 as in
   `gates.py`: it has to hold for all the control plants and for half B, those with an odd id.
5. **New: too little data is not a pass.** December has few hours with a high price. If gate 4 finds no matched hours for a group, or gate 1 no hour
   with a quarter of the fleet unrestricted, that gate is reported as "not decided".
6. **The wording follows the whole period** (METHOD.md). The gates are also run on April 2025 to December 2026. April 2025 is outside the limit
   of gate 1, so a good December does not turn the gap into curtailment. It says that version 4 holds on a month nobody had seen.

## What one month can say (measured on 29 December 2026, before the test)

The gates were made for the whole period. The same code was run on each of the 20 months of release v1.0, all of them already seen, one
at a time (`tools/gates_by_month.py`):

| Gate | Months that pass alone | Why the others do not |
|---|---|---|
| 1 | 19 of 20 | April 2025 |
| 2 | 15 of 20 | Bias of −4.1 to −6.1 from October 2025 to January 2026, and in November 2026 |
| 3 | 13 of 20 | METHOD.md already says that single months can be outside |
| 4 | 3 of 20 | In most, price explains less than sky and sun do; in some, the control plants do not include zero |
| All four | 2 of 20 | June and July 2025 |

December 2025 passes 1 and 3 and fails 2 and 4. **So version 4 is expected to fail gates 2 and 4 in December 2026 too, and that would not show that it
got worse.** Gate 1 is the one that tells something new about the model in a single month. Rule 4 stays as written; these figures have to be shown next to the result.

## What is reported and does not decide

7. **Each zone, on its own** (M). A zone that fails is shown as failing, and one where the four gates pass says so with its name.
8. Bias at midday, hours 11 to 16, for the fleet and the average plant (M, C).
9. **New: control plants of the test blocks alone** (blocks as in C), all and half B. They are the only ones that took no part in learning the
   curve or in choosing its form. In the test part they did not include zero: −0.93 (−1.28 to −0.40), and half B −0.64 (−1.04 to −0.17). So a failure
   of gate 4 in December would be no surprise.
10. The number of hours and plants behind each figure.

## After the test

11. If a gate fails, version 4 stays published with that failure. December is then a seen month.
12. **Rules for the next change of the model**, M and C together:
    - learned and chosen on the development blocks only, and never on control plants with an odd id;
    - kept only if mean absolute error improves, and neither the absolute bias nor the absolute bias at midday gets worse, for the fleet and
      the average plant;
    - no use of price, date or registry in a correction;
    - tested once, on months not yet published when the change is frozen.

## How it is run

`curtailment gates` runs it (`curtailment_cl/december.py`) when December 2026 is the last month of the dataset, and writes `december.json`. A later build
calibrates December with January too, so it does not run it again. If a day of the month lacks generation, prices, registry or an estimate, the
gates are not computed and the notes of the release say so; the test is then run by hand with `--to 2026-12` once the data are complete.
Blocks use the coordinates of `plants.parquet`, with three decimals. That gives the 345 and 378 plants of C, and the seven positions
corrected on 28 December stay in their block.

The monthly release runs on day 20 and builds the dataset with the new month. That first run is this test, whether or not anyone is watching.
