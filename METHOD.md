# Method

Vertimiento.cl (curtailment-cl) is an independent project, not affiliated with the grid operator, the Coordinador Eléctrico Nacional. Available energy,
bands and gaps are its own estimates; generation, prices and the registry are the Coordinador's data. A short version is on the
[web page](https://vertimiento.cl/en/method), where the gates below are called validation tests.

Every threshold below lives in `curtailment_cl/config.py`. Per plant only its design is fitted, as step 4 describes; one curve for cloud is shared by all.

The dataset covers solar plants in all of Chile, from Arica to Los Ríos. The model is version 4: version 2 plus a correction under cloud
([docs/CLOUD_PROTOCOL.md](docs/CLOUD_PROTOCOL.md)). Version 3 was version 2 on the whole country. Version 2 was chosen on 101 plants of Antofagasta and
Atacama: how it was chosen, what was rejected and how it did on months kept apart is in
[docs/MODEL_V2_PROTOCOL.md](docs/MODEL_V2_PROTOCOL.md). It was then applied to the rest of the country without changing it. The rules for
that were written before any result: [docs/NATIONAL_PROTOCOL.md](docs/NATIONAL_PROTOCOL.md). Version 4 also had to meet
the stricter rules of [docs/MODEL_V4_PROTOCOL.md](docs/MODEL_V4_PROTOCOL.md), and the rules of the December 2026 test are in
[docs/DECEMBER_2026_PROTOCOL.md](docs/DECEMBER_2026_PROTOCOL.md).

## What is measured

For each plant and hour, `available_mwh` is the energy the plant could have injected given the sun it received. `injected_mwh` is
what it injected. The official registry (`registry_mwh`) is the Coordinador's figure for reductions.

The registry is not a log of orders. While a pro-rata reduction is in force, the
[official procedure](https://www.coordinador.cl/wp-content/uploads/2026/11/Procedimiento_Recortes_ERV.pdf) defines it as

    registry = max(0, day-ahead availability − measured generation)

and zero otherwise. Two things follow. Where the registry is positive, comparing it with this estimate tests the day-ahead forecast.
Where it is zero, a gap between `available_mwh` and `injected_mwh` has no official counterpart.

The formula does not explain every zero. In part of the zero-price hours with a limiting order in force, the day-ahead availability was above
generation, most of those orders state a pro-rata reduction, and the registry still reads zero. The reason is not known here. The share
is in `findings.json` (`orders.zero_price_without_registry.share_where_day_ahead_was_not_above_output` is its complement). Release v1.0 had the
day-ahead programme for 48 days only and showed a smaller part; since v1.1 every day of the period has it.

## Estimator A: physics

1. **Irradiance.** Hourly satellite GHI, DNI and DHI (Open-Meteo, 0.05° cells), temperature and wind (NASA POWER). Satellite data for
   Chile starts in April 2025, which sets the start of the dataset.
2. **Cloud.** The satellite sees more sun than arrives under cloud. GHI, DNI and DHI are multiplied by a factor that depends only on clearness
   (satellite GHI over a clear-sky GHI): 0.58 at 20 %, 0.63 at 40 %, 0.79 at 55 %, 0.89 at 70 %, 0.99 at 85 % and 1 from 100 %. It is one curve for
   all plants, learned on unrestricted hours of 178 plants. The published `ghi`, `dni` and `dhi` are the satellite's own.
3. **Conversion.** Ten-minute steps: each hourly irradiance value is spread along the clear-sky curve inside its own hour. Hay-Davies
   transposition on a horizontal single-axis tracker with backtracking or a fixed north-facing plane; incidence losses; Faiman cell
   temperature; −0.36 %/°C. Output is clipped in every step at the plant's observed capacity (99.9th percentile of generation).
4. **Design.** For each plant, by least absolute error on *unrestricted hours of the other months*: the effective DC capacity (it absorbs
   module capacity, bifacial gain, soiling and wiring losses); tracker (ground cover ratio 0.25, 0.35 or 0.5; limit 50°, 55° or 60°) or
   fixed (tilt 10°, 20° or 30°); and a time shift of −20 to 20 minutes, which stands for slope, horizon and clock offsets. Near months
   weigh more: a month two months away weighs 1/e, because soiling, repairs and new modules change a plant.
5. **Band.** 5th to 95th percentile of the plant's own error in unrestricted hours, added to the estimate.

The month being estimated never takes part in its own scale or its own observed capacity. The band does use every month.

Each monthly release adds one month to the previous one and leaves the published months as they are (`curtailment extend`). So a month added
this way is calibrated with the months before it only, while those of release v1.0 also used the ones after. A full build calibrates every
month from both sides, and is only made by hand, as a new release that says so.

The scale is fitted twice. Partial outages are only visible once there is an estimate, so the first fit finds them and the second leaves
their hours out.

## Estimator B: envelope

95th-percentile quantile regression of generation on solar geometry and season. It uses no irradiance and no physical model, so its
errors are of another kind. It is not fully independent of A: both are fitted on the plant's own generation. It is only a cross-check: no
published figure comes from it.

## Hour classes

Checked in this order: `night` (GHI ≤ 50 W/m²), `outage` (no generation all day), `no_irradiance` (the satellite series has a hole),
`registry` (official entry above zero), `reduced` (15-day peak output below 75 % of the 15-day peak estimate: part of the plant is out),
`no_price`, `unrestricted` (price at the plant's
busbar above 10 USD/MWh), `low_price`, `zero_price` (≤ 1 USD/MWh). Outages never count as a gap, and
partial outages only when the registry has an entry: sustained curtailment lowers the peak too, so the entry comes first.

**Use of the registry.** Its values never enter the estimate. It is used to choose which hours are unrestricted, and in the
final comparison.

## Gates

| Gate | Question | Passes when |
|---|---|---|
| 1 | Does A reproduce generation in unrestricted hours? | Fleet RMSE ≤ 11 %, MAE ≤ 7 %, \|bias\| ≤ 4 % of capacity, overall and every month. Limits from the [Norma Técnica](https://www.cne.cl/wp-content/uploads/2025/04/2025.03-PROGRAMACION-DE-LA-OPERACION.pdf), art. 2-93, for 48 h solar forecasts |
| 2 | Do A and B agree in clear hours? | Fleet MAE ≤ 7 % and \|bias\| ≤ 4 % |
| 3 | Does the total over the period match the registry, in the hours where the registry has an entry? | Total within 15 %. Single months can be outside; `gates.json` counts them |
| 4 | Is the gap in zero-price hours a property of the system or of the model? | See below |

**Zones.** An error upwards in one zone can offset one downwards in another. `findings.json` repeats gates 1 and 3 and the gaps for four
zones (`zones`): Norte Grande (Arica y Parinacota, Tarapacá, Antofagasta), Norte Chico (Atacama, Coquimbo), Centro (Valparaíso to Maule)
and Sur (Ñuble to Los Ríos). The gates are decided on the whole fleet.

Gates 2 and 4 use a clear-sky reference to tell clear hours from cloudy ones. Its altitude and monthly turbidity come from the tables in
pvlib for each place. The cloud curve uses the same reference.

Gate 1 also reports how many plants pass on their own. Most do not: use the fleet, or a plant with its own error next to it.

Gate 2 was redefined in version 2. B is a 95th-percentile envelope and sits above output, while A aims at the centre, so version 1 compared
unlike things. Now the same envelope is fitted to A, on the same hours, and the two envelopes are compared with the same limits. This was
decided after seeing version 1 fail, and written down before running it. The version 1 comparison still fails and is in `gates.json` as
`against_central_estimate`.

Gate 3 is weak by construction. The registry inherits the day-ahead forecast, so agreement rules out errors of units or clock. It does not
prove accuracy. It also tests only the total, where errors of plants cancel out: of the 36 comparable plants with more than 5 GWh in the
registry, 12 are within 15 % on their own (April 2025 to November 2026).

**Gate 4.** The design asked that the gap depend on system variables and not on model variables. Two tests implement it:

- *Placebo.* Small distributed plants (PMGD) see the same sun through the same model but do not appear in the registry. Gap in
  zero-price hours minus gap in hours above 30 USD/MWh, within the same plant, month and hour of day. It must be above zero for the plants
  in the registry, not distinguishable from zero for the rest, and the two 90 % intervals (days resampled) must not overlap. Since version 4
  the same is also required of the half of the control plants (odd plant id) that took no part in the cloud curve. `placebo_by_zone` is reported only.
- *Regression.* Price must explain more of the gap than clearness, zenith and temperature do, each added after the other.

The placebo was added after the design document and after a first look at 2026 data. It makes the gate harder, not easier.

**If any gate fails, the gap is called an unexplained gap, not curtailment.** The dataset has no column named `curtailment_mwh`
for that reason.

## Check against dispatch instructions

The Coordinador publishes every instruction it gives (`instrucciones-operacionales-cmg`), with the power ordered and, in the reason field,
the power available at that moment. The estimate never uses them. They are joined to the finished dataset as `ordered_mw`,
`stated_available_mw` and `limited_share`.

- An order holds until the next one to the same plant, for 120 minutes at most, and not past midnight. An hour has values when an order
  is in force for at least half of it.
- An order limits a plant when it is under 95 % of the available power it states and at least 1 MW under it.
- The question asked is what share of the gap without a registry entry falls under a limiting order.

This source was found after the gates were defined, so it is not a gate and does not change their result. Its limits: stated available power
is reported by the plants and reads high when they run freely; an order can also be due to reserves or to the local network; battery orders
(`SAE`) are left out.

Two more official sources are joined the same way, as labels (`curtailment_cl/notices.py`): `work_notice`, the share of the hour covered by a work that the
plant asked to do disconnected, and `limit_notice`, the share under a limitation it declared, with `limit_notice_mw`, the MW it wrote. Those MW are mostly
what the plant could still deliver and at times what it had lost, so they are published as written. A notice says that something was declared for that hour,
not that it happened or that it explains the difference. Drafts and cancelled notices are left out. The limitations are practically empty since July 2026.

### Reason of each order

The same instructions carry the reason that the Coordinador gives for them (`zona_desaclope`): a pro-rata reduction of the whole system, a
line or substation at its limit, or security. `order_zone` keeps the reason in force for most of the hour, and `findings.congestion` splits
the gap under a limiting order by it, with a 90 % interval from resampling weeks.

- **Check with prices.** The marginal cost at Polpaico 500 kV, south of the northern lines, takes no part in the split. It is read only for plants north of it (latitude above -32). It should be well
  above zero when a line is the reason, and near zero when the whole system has a surplus.
- **Check with meters.** `tools/check_line_flows.py` reads the metered flow of the Nueva Pan de Azúcar - Polpaico line on sample days. It
  separates hours in which the line was loaded from hours in which one of its two circuits read zero. It describes the sample only.
- The reason is the operator's statement. Network flows are not recomputed, and the split says nothing about hours without an order.

## Known limits

- **What gate 1 cannot see.** An error of 8 % in energy is only 3 to 4 % of capacity in the hours tested, so it passes. Gate 3 would also
  let it pass.
- **Gate 1.** It fails in one month of twenty: April 2025 (bias 4.93). Correcting for cloud did not help that month. Norte Grande, Norte Chico and
  Centro also fail on their own in April 2025, and only then; Sur passes. It is the first month of the data, calibrated with later months alone, which is
  less accurate; that explains a part at most. The limit was not moved.
- **The estimate reads high at midday.** In unrestricted hours 11 to 16 the fleet bias is 2.7 % of capacity (3.6 % in version 3).
- **Gate 4 passes for the country and not in each zone.** The control plants show −0.14 % of capacity (−0.38 to 0.17), and the half that was
  kept out of the cloud curve −0.10 (−0.36 to 0.18). On their own, those of Norte Chico read 0.75 (0.30 to 1.19) and those of Sur −0.51 (−0.89 to −0.14).
- **The control gap in energy is not zero.** It is 82 GWh (21 to 145), of which hours with a control in the same month and hour give 0.1 GWh. The total
  subtracts one mean bias for all hours, and the bias of zero-price hours is not that mean. Read the 361 GWh of the plants in the registry with that in mind.
- **In November 2026 some control plants were really limited.** After a fault on 8 November the Coordinador capped 121 small plants (PMGD) at 15 % of
  installed capacity from the 10th, and at 16 % from the 25th ([Diario Financiero](https://www.df.cl/empresas/energia/nueva-falla-electrica-provoca-desconexion-de-pmgd-y-coordinador-limita-al),
  [Redimin](https://www.redimin.cl/el-coordinador-levanto-limites-de-inyeccion-a-un-grupo-de-pequenas-centrales-tras-la-falla-de-noviembre)). The registry does not
  record it. No list of them was found; 91 control plants behave that way (`tools/limited_pmgd.py`) and give 19 of the 82 GWh. That part is not
  model error. Of the 52 GWh of that month 33 remain unexplained, and 19 of October 2026; they also show under clear skies and at normal prices.
  The published figures and gates keep these plants. The December 2026 test leaves them out (rule 13 of its protocol).
- **The control group is no longer next to the plants it controls.** In the two northern zones it has 123 plants; in Centro and Sur, 519. The
  plants in the registry are mostly northern. Read the zone table before the total.
- **Plants limited almost always.** The estimate is clipped at the plant's highest output. A plant in the registry that never reached 75 % of its
  catalogue capacity is flagged `capacity_understated`: its estimate is a lower bound, and it is out of gates 3 and 4 and of the findings.
- **Wind and surroundings are not modelled.** Hills, trees, buildings and trackers lying flat in strong wind lower output, and the estimate ignores them. Measured in December
  2026: at gusts above 36 km/h trackers of Norte Grande lose 1.7 % of capacity (0.1 to 3.0), and with a low sun fully behind a hill the estimate reads 3 to 6 points high. Together
  they may explain about 7 GWh of a gap that was 377 when it was measured, with one plant more. Four corrections were tried and none met the rule set beforehand, so the model did not change:
  [docs/SITE_PROTOCOL.md](docs/SITE_PROTOCOL.md) and, in Spanish, [docs/INVESTIGACION.md](docs/INVESTIGACION.md).
- **Clouds are corrected, not solved.** A second satellite product confirms the excess under thick cloud. The curve leaves the estimate 1.5 % of capacity high under a clear sky (0.4 without it), reads low in the few very cloudy hours of Norte Grande, and does not tell low cloud from
  high cloud. 98 % of the 361 GWh fall under a clear sky, so the error left under cloud does not explain them. Measured in December 2026, with no change to the model: [docs/SKY_PROTOCOL.md](docs/SKY_PROTOCOL.md) and, in Spanish,
  [docs/INVESTIGACION_NUBES.md](docs/INVESTIGACION_NUBES.md).
- **Aerosols and water vapour are not corrected.** Under a clear sky each raises the estimate by 0.6 to 0.8 % of capacity between a light and a heavy day of the same month. Together they may explain about 8 of the 361 GWh (5.9 to 9.8). A correction was tried on development plants
  and did not meet the rule set beforehand. Measured in December 2026, with no change to the model: [docs/AEROSOL_PROTOCOL.md](docs/AEROSOL_PROTOCOL.md) and, in Spanish, [docs/INVESTIGACION_AEROSOLES.md](docs/INVESTIGACION_AEROSOLES.md).
- **Hours without irradiance.** The satellite series has holes, among them 1 to 5 April 2025. Those hours stay in the dataset as `no_irradiance`,
  without an estimate. `findings.json` counts them.
- **Two doubtful busbars.** PMGD Corso and PMGD Mitchi are priced, as the day-ahead programme states, at a busbar far from their
  coordinates. Both are control plants and move the control gap very little.
- **Registry entries on days without output.** They are classed as `outage`, so they are left out of the registry comparison.
- **Some zeros in the generation file are not real.** Found on 30 December 2026 by comparing it with the Coordinador's billing meters (`medidas-v2`): 300 small
  plants in January, June and October 2026, paired with their meter by name before seeing any figure. Ten pairs are left out, nine because the meter does not follow
  the plant and one without data to compare. In 129 of the other 290 the file gives zero in 7,862 daytime hours in which the meter shows output: 20.3 GWh, 2.9 % of their energy in those months. About 60 % of the hours
  classed as `outage` in this sample were of that kind, so `outage` means "zero all day in the source", not always a failure. Those days never count as a gap; the false zeros that remain
  give 1.4 of the 35.6 GWh of gap at zero price of these plants. In 12 large plants without a battery it is rare: 108 of 45,522 daytime hours. Everywhere else the two sources
  agree so closely (within 1 % in 99 % of the hours in which the small plants produce well) that the file probably comes from the same meters: this checks the publication, not the
  sensors. No meter data were found before December 2025. Nothing was corrected.
- **Plants with storage.** 38 plants share a connection with a battery, known from the battery series of the generation file. Charging lowers what
  they inject, and the sources do not say how much of it was already discounted. They stay in the dataset, flagged `storage_coupled`, and out
  of gates 3 and 4 and of the findings.
- **One plant with a battery was not flagged until release v1.2.** PFV Sol del Desierto (id 1740, 230 MW) was treated as if it had none. In November 2026 its meter equals its
  output plus what the series "BESS del Desierto" injects, less what it withdraws (correlation 0.9999, 1 % apart in energy), and that battery has worked since April 2025, the first month
  of the data. Found and corrected on 30 December 2026, before the December test. All battery series of the generation file were then checked against the list, and no other
  plant covered here was missing. No estimate, band or hour class changed. The gap without a registry entry went from 377 GWh in 41 plants to 361 (306 to 421) in 40; the registry
  comparison from 4,433 to 4,119 GWh, and its ratio in gate 3 from 1.085 to 1.093. The four gates give the same result. The studies of wind, surroundings and clouds, and releases v1.0
  and v1.1, have the figures from before.
- **Summer middays.** Prices are near zero almost every day, so there are few unrestricted midday hours in summer with which to check the
  estimate. The matched figure in `findings.json` states what share of the energy has a control.
- **Other causes.** A gap at zero price can also come from a plant's own decision, a local network limit, testing, or a failure
  shorter than the filters detect. Dispatch instructions show when a limiting order was in force, not always its reason.
- **Placebo.** PMGD plants are smaller and more often fixed-tilt than plants in the registry. They control for sun and price, not for size.
- **Clock changes.** The source has 24 rows on days with 23 or 25 hours. The offset in force at noon is used for the whole day.
- **Unstable paging.** The day-ahead service repeats and drops about 2 % of rows between pages.
- **Not covered.** Of the solar plants in operation in the catalogue: 13 without a usable position, among them Libélula (133 MW); Jama (two units under
  overlapping series); 7 without a generation series or a busbar; and 18 whose series is close to zero or too short to calibrate. The build
  prints this list, and the registry names that match no plant.
- **Corrected positions.** The catalogue places seven plants away from their panels: Guanchoi (46 km), Conejo Solar (15), Meseta de los Andes
  (13), Santa Teresita (11), Argomedo (10), Azabache (6) and Parque Santa Cruz (3). `overrides.json` moves them to the site that
  [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) gives under the same name, with panels visible in satellite images; Guanchoi
  is the midpoint of its two halves. The seven sites were chosen before looking at the errors. All 723 plants were computed again on 28
  December 2026: the other 716 gave the same values as before. With version 4 of
  the model the median error of a plant went from 5.90 to 5.89 %, the plants within the three limits from 502 to 503, and the ratio of gate 3 from
  1.080 to 1.085. The four gates give the same result for the country, but **the centre zone no longer meets the 15 % of gate 3**: its ratio went from
  1.123 to 1.163, because of Meseta de los Andes. Seven months of twenty stay outside that limit. The cloud curve was not learned again; the results in
  `docs/CLOUD_PROTOCOL.md` are from before this correction. A rough check of the seven sites, on unrestricted hours of June 2025 to November 2026, included hours of its test part.
  The rest of the catalogue is not fully verified: 93 plants have no mapped solar plant within 500 m nor one of the same name nearby.
- **Source of the output in that run.** The page with the real generation did not deliver its files that day, so the hourly output came from the data
  already published by the viewer, which has the same values rounded to 0.01 MWh or finer. Later the same day the page delivered the twenty months, and they
  match that output in all plants. The only difference is hour 1 of the two days the clock moved forward, an hour that does not exist: the page gives zero and the
  dataset leaves it empty. Price busbars and the days of the day-ahead sample were kept as published.
- **Repeated rows.** The generation file of December 2025 lists 32 series twice on the 31st, with equal values. They count once.

## Siting

`prices.parquet` has the hourly mean of the real marginal cost of 105 busbars. `siting.json` summarises it per busbar: hours a year at or below several prices, share of free hours by hour and
month, and the average price paid by a load that runs only the cheapest N hours a day. That last figure assumes perfect foresight;
`cost_8h_using_yesterday` runs the hours that were cheapest the day before. Prices are energy only: no transmission, capacity or
ancillary-service charges, and a new large load would move them.
