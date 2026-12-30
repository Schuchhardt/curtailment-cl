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

## Amendment of 29 December 2026: control plants held at a cap

Written the same day as the rest, after looking at November 2026 and before this project had any data of December. Rule 13 changes which plants the
gates see; it does not change the model, the limits, the hour classes or any published figure.

On 10 November 2026 the Coordinador capped 121 small plants (PMGD) at 15 % of installed capacity after a fault; 16 % from 25 November, and, according to the
[press](https://electromineria.cl/coordinador-electrico-eleva-limite-inyeccion-89-pmgd/), 21 % for 89 of them from 25 December. A plant held at a cap is not a control, nor are its hours unrestricted, whatever its price and registry say. The filter for
reduced days takes out most of those hours, not all.

13. **New: those plants are left out of the four gates on December**, and of what is reported by zone, at midday and for the test blocks. They are the 91 of
    `curtailment_cl/limited_pmgd.json`: median output of hours 11 to 17 between 12 and 20 % of observed capacity on 10 or more of the 19 days from 12
    to 30 November (`tools/limited_pmgd.py`).
    - The list comes from November alone and is now fixed. They stay out for the whole month, released or not, and no plant is added or removed because of its
      output in December: that would be choosing by the result.
    - It is a guess from behaviour, because no official list was found. In the 19 earlier months the same rule marks 0 to 6 plants, and none from June to October 2026.
      Around 30 of the 121 are missing: hydro and wind plants, which this project does not cover, or solar ones that did not behave so clearly.
    - If the official list is obtained before the result is known, it replaces this one, with its source written down.
    - **The gates with every plant are computed and published next to it** (`gates_with_every_plant`). If the two differ, that is said wherever the result is given.

Rehearsed on two months already seen, the rule changes no outcome. November 2026: gate 1 passes, 2, 3 and 4 fail, with and without them; the control plants go
from −1.34 (−2.02 to −0.47) to −1.10 (−1.66 to −0.43). December 2025: 1 and 3 pass, 2 and 4 fail, both ways.

The gates on the whole period (rule 6) keep every plant, so they stay comparable with those already published.

## Amendment of 29 December 2026: only December is computed

Written before this project had any data of December. The monthly release no longer builds the whole period again. It takes the rows of release v1.0,
estimates December from them, and does not touch the other months (`curtailment_cl/extend.py`). The model, the limits and the hour classes are the same.

- December is calibrated as rule 3 says, from the earlier months only. Nothing changes for rules 4 and 5.
- In rule 6, April 2025 to November 2026 enter as published in v1.0, not calibrated again with December.

Rehearsed on November 2026, estimated again from its own raw files and the 19 earlier months of v1.0. Every gate has the same outcome as in v1.0, on that
month alone and on the whole period, and no figure of gate 1, 2 or 3 moves by more than 0.02 points for the fleet. Available energy differs by 0.003 %. Two small
control plants (1662 and 2375) lose their estimate, 806 plant-hours: with the partial outages already published taken out, they have fewer than the 150
unrestricted hours that a calibration needs. They come back when they have enough.

## Amendment of 30 December 2026: a plant with a battery

Written before this project had any data of December, under rule 1, which lets an error in the data of a plant be corrected before the result is known. Rule 1 names position and busbar;
here the error is a missing battery flag, so it is written down.

- PFV Sol del Desierto (id 1740) shares its connection with a battery, which METHOD.md leaves out of gates 3 and 4. It was not in the list. Source: the series "BESS del Desierto" of the
  generation file and the billing meter of the plant. Every other battery series was checked, and no other plant covered here was missing.
- It is out of gates 3 and 4 in the December test, and in the gates on the whole period (rule 6), from release v1.2 on. The model, the limits and the hour classes are the same.
- **It was found while comparing generation with meters. Its effect on the gap was known when the author decided to correct it before the test, not after.** On the whole period the four gates give the same result, and the ratio
  of gate 3 gets slightly worse, from 1.085 to 1.093.
- The table of months above was computed again without the plant and every count is the same. In gate 3, June 2026 now passes and July 2026 does not.
## After the test

11. If a gate fails, version 4 stays published with that failure. December is then a seen month.
12. **Rules for the next change of the model**, M and C together:
    - learned and chosen on the development blocks only, and never on control plants with an odd id;
    - kept only if mean absolute error improves, and neither the absolute bias nor the absolute bias at midday gets worse, for the fleet and
      the average plant;
    - no use of price, date or registry in a correction;
    - tested once, on months not yet published when the change is frozen.

## How it is run

`curtailment gates` runs it (`curtailment_cl/december.py`) when December 2026 is the last month of the dataset, and writes `december.json`. A later release
adds other months and does not run it again. If a day of the month lacks generation, prices, registry or an estimate, the
gates are not computed and the notes of the release say so; the test is then run by hand with `--to 2026-12` once the data are complete.
Blocks use the coordinates of `plants.parquet`, with three decimals. That gives the 345 and 378 plants of C, and the seven positions
corrected on 28 December stay in their block.

The monthly release runs on day 20 and adds the new month to the dataset. That first run is this test, whether or not anyone is watching.
