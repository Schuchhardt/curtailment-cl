# Protocol for the next model change (written before any version 4 result)

Version 3 covers 723 plants. Gates 2 and 3 pass; gates 1 and 4 do not. These rules were written after reading the version 3 result and
before any work on version 4. They govern the next model change and the December 2026 test. They do not change any published figure:
the version 1, 2 and 3 results stay as they are.

## What version 3 showed

- **Gate 4 fails nationally, and the reason is geographic.** The control plants give −2.16 % of capacity (−2.65 to −1.75). Their gap in
  energy includes zero in Norte Grande and Norte Chico and does not in Centro (−121 GWh) and Sur (−15 GWh). The model holds where the sky
  is clear and drifts where it is not. The risk was stated in the national protocol before the run, and it happened.
- **Version 2 improved the mean absolute error and worsened the bias.** On development months the fleet MAE went from 3.83 to 3.00 and the
  bias from 1.08 to 1.68; on the test months the bias went from 2.01 to 2.18. The selection score of the version 2 protocol was mean
  absolute error alone, while gate 1 is decided on bias. The search was pointed at a target the gate does not measure.
- **The bias is a tail, not a level.** The version 2 protocol records that what is left of the bias comes from about 4 % of hours in which a
  plant gives far less than the sun allows, with a median error close to zero.

## 1. The selection score includes bias

A candidate is kept only if, on the development months, it improves the mean absolute error **and does not worsen the absolute bias**, for
the fleet and for the average plant, each computed with every month predicted from the other months only. The bias at midday (hours 11 to
16) is reported beside them and may not worsen either, because midday is when a reduction is most likely and a model that reads high there
inflates the gap it is meant to measure.

A candidate that improves the error and worsens the bias is recorded as rejected, with both numbers.

## 2. The contamination test, run before any model change

The hours that decide gate 1 are classed `unrestricted`: daylight, no registry entry, busbar price above 10 USD/MWh. A reduction ordered
for a network limit does not need a low price, so a curtailed hour can land in that class. If it does, the control sample holds the event
the project measures, and its mean is the wrong statistic for it.

The dataset already carries `ordered_mw`, `stated_available_mw` and `limited_share` from the dispatch instructions. The instructions enter
no estimate and are independent of the registry, so they can classify hours without circularity.

**The test.** Among `unrestricted` hours, take those where the estimate reads high by more than 25 % of capacity — the tail named in the
version 2 protocol. Report the share of them with a limiting order in force (`limited_share > 0.5`), and the same share among all other
`unrestricted` hours.

**Decided in advance.** If the share in the tail is at least three times the share in the rest, the class is contaminated. Gate 1 is then
reported twice, on all `unrestricted` hours and on those without a limiting order, with both published and neither replacing the other,
and the hours under an order stop being used to fit the scale. If the share is not three times the rest, the bias belongs to the model and
version 4 has to remove it.

Either way the limits do not move, and the version 3 numbers stay published.

A confirmed contamination is also a result in its own right: it would mean reductions occur above the price threshold, where no
classification built on price can see them.

## 3. Control plants held out, stratified by zone

Gate 4 asks whether the gap belongs to the system or to the model, and answers it with plants outside the registry. A correction fitted on
hours that include those plants would make the placebo pass in part by construction.

Before any fitting, the control plants are split in two halves within each of the four zones, by the parity of the plant id. Half A may take
part in any fitting, calibration or selection. Half B takes part in none, and gate 4's placebo is computed on half B alone. The split is
stratified by zone because the national result showed the control group carrying a different climate from the plants in the registry.

## 4. The zone rule, made symmetric

The national protocol fixed that a zone which fails is shown as failing even if the country passes. The opposite case was not written down,
and version 3 produced it: the control gap includes zero in the two northern zones and does not nationally.

From here on the four gates are reported by zone as well as for the country, and **a zone where all four pass carries its own finding, named
as such, while the country keeps the wording its own result earns**. A finding reported for a zone states its zone in the same sentence.

This completes a rule that was already written in one direction. It is not a lower bar: a zone has to pass the same four gates, with the same
limits, on its own plants.

## 5. What does not move

The limits: 11 % RMSE, 7 % MAE, 4 % bias in gates 1 and 2, 15 % in gate 3, the gate 4 conditions as written in version 1. The registry never
enters an estimate. Rejected candidates are published beside the accepted one.

## Test months

December 2026 onward, not yet published anywhere. Every choice is made on months already published; the chosen version runs on the new months
once, and that result is published whatever it says.

## Result of the contamination test (added afterwards, before any version 4 model)

Run on the version 3 dataset as exported to `web/data.tar.gz`; `tools/diagnose_gate1.py` repeats it without a key. The export carries the
hourly means of the ordered and the stated power, not `limited_share`, so an hour counts as limited when those means meet the rule in
`config.py`. That is close to `limited_share > 0.5`, not identical.

| Unrestricted hours | Tail (reads high by over 25 %) under an order | The rest under an order | Ratio |
|---|---|---|---|
| All plants | 1.09 % of 36,506 | 0.95 % of 1,434,434 | 1.15 |
| Plants in the registry | 8.48 % of 4,691 | 14.78 % of 92,310 | 0.57 |
| Hours with an order known | 41.5 % of 959 | 44.5 % of 30,631 | 0.93 |

**The class is not contaminated: no ratio is near three.** By the rule fixed above, the bias belongs to the model and version 4 has to remove
it. Leaving the limited hours out would not help either: April 2025 goes from 4.82 to 4.69. Only 39 plants have orders, so for the
rest the test says nothing.

**Plants with a battery.** Gates 3 and 4 leave them out and gate 1 does not. They add 1.52 of the 4.82 points of April 2025. Leaving them out
does not make gate 1 pass: April 2025 stays at 4.06 and January 2026 goes out, at 4.10. Gate 1 keeps every plant. This was looked at after
the result, so it is a description and not a proposal to change the gate.

**Where April 2025 comes from.** The two northern zones add 3.22 of the 4.82 points, Centro and Sur 1.60. A correction for cloud acts mostly
in the centre and south, so it may fix gate 4 and leave gate 1 failing. April 2025 is also the first month of the data: it is the
only one calibrated with later months alone, the nearest ones with a lower sun. April 2026 has months on both sides and reads 3.08.
Whether the edge explains the difference is not tested; it needs the irradiance, which the export does not have.

### Repeated on version 4

This test was run before version 4, on a branch that was not merged, so `main` published version 4 without it. `web/data.tar.gz` now holds
version 4, and the same tool on it gives:

| Unrestricted hours | Tail under an order | The rest under an order | Ratio |
|---|---|---|---|
| All plants | 1.18 % of 34,835 | 0.95 % of 1,430,497 | 1.24 |
| Plants in the registry | 9.14 % of 4,509 | 14.73 % of 92,397 | 0.62 |
| Hours with an order known | 43.1 % of 957 | 44.5 % of 30,582 | 0.97 |

Same answer: not contaminated. Without the hours under an order, April 2025 goes from 4.94 to 4.83, still outside.

## The four gates by zone (section 4)

`curtailment gates` now writes them to `gates.json` under `zones`, with the same limits and conditions. A gate that a zone has no plants to
decide is listed under `undecided` and counts as not passed. The code came after the national version 4 result was known; the rule it
implements did not.

**The published dataset predates this code, so gate 2 and the regression of gate 4 by zone are pending**: they need irradiance and the
envelopes, which only the full dataset has. Gates 1 and 3 by zone were already published. The contrasts of gate 4 come from the web export with
`tools/zone_contrasts.py`, which gives the published national figures to the last digit. Gap at zero price, % of capacity, 90 % interval:

| | Gate 1 | Gate 2 | Gate 3 | Plants in the registry | Control plants | Controls held out | Contrasts of gate 4 |
|---|---|---|---|---|---|---|---|
| Norte Grande | fails (April 2025) | pending | passes | 3.22 (2.35 to 4.07) | 0.18 (−0.39 to 0.72) | 0.08 (−0.78 to 0.87) | met |
| Norte Chico | fails (April 2025) | pending | passes | 3.24 (1.97 to 4.26) | 0.75 (0.30 to 1.19) | 0.73 (0.26 to 1.18) | **not met** |
| Centro | fails (April 2025) | pending | passes | 10.47 (9.08 to 12.20) | −0.22 (−0.52 to 0.07) | −0.18 (−0.46 to 0.10) | met |
| Sur | passes | pending | undecided | −0.46 (−3.88 to 3.07), one plant | −0.51 (−0.89 to −0.14) | −0.50 (−0.98 to −0.02) | **not met** |

**No zone passes the four gates, whatever the pending parts say**, so no zone carries its own finding. Norte Grande and Centro are short of it by
gate 1, in one month, and by what is pending. The gap of Centro rests on five plants.
