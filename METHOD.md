# Method

Every threshold below lives in `curtailment_cl/config.py`. Nothing is tuned per plant except one number, described in step 3.

## What is measured

For each plant and hour, `available_mwh` is the energy the plant could have injected given the sun it received. `injected_mwh` is
what it injected. The official registry (`registry_mwh`) is the Coordinador's figure for reductions.

The registry is not a log of orders. While a pro-rata reduction is in force, the
[official procedure](https://www.coordinador.cl/wp-content/uploads/2026/11/Procedimiento_Recortes_ERV.pdf) defines it as

    registry = max(0, day-ahead availability − measured generation)

and zero otherwise. Two things follow. Where the registry is positive, comparing it with this estimate tests the day-ahead forecast.
Where it is zero, a gap between `available_mwh` and `injected_mwh` has no official counterpart.

## Estimator A: physics

1. **Irradiance.** Hourly satellite GHI, DNI and DHI (Open-Meteo, 0.05° cells), temperature and wind (NASA POWER). Satellite data for
   this area starts in April 2025, which sets the start of the dataset.
2. **Conversion.** Solar position at mid-hour; Hay-Davies transposition on a horizontal single-axis tracker (±55°, GCR 0.35,
   backtracking) or a fixed 20° north-facing plane; incidence losses; Faiman cell temperature; −0.36 %/°C. Same values for all plants.
3. **Scale.** One effective DC capacity and one mount type per plant, chosen by least absolute error on *unrestricted hours of the
   other months*. It absorbs module capacity, bifacial gain, soiling and wiring losses. Output is clipped at the plant's observed
   capacity (99.9th percentile of generation).
4. **Band.** 5th to 95th percentile of the plant's own error in unrestricted hours, added to the estimate.

The month being estimated never takes part in its own scale or its own observed capacity. The band does use every month.

## Estimator B: envelope

95th-percentile quantile regression of generation on solar geometry and season. It uses no irradiance, so it shares neither data nor
assumptions with A. It is only a cross-check: no published figure comes from it.

## Hour classes

Checked in this order: `night` (GHI ≤ 50 W/m²), `outage` (no generation all day), `reduced` (15-day peak output below 75 % of the
15-day peak estimate: part of the plant is out), `registry` (official entry above zero), `no_price`, `unrestricted` (price at the plant's
busbar above 10 USD/MWh), `low_price`, `zero_price` (≤ 1 USD/MWh). Outages and partial outages never count as a gap.

**Use of the registry.** Its values never enter the estimate. It is used to choose which hours are unrestricted, and in the
final comparison.

## Gates

| Gate | Question | Passes when |
|---|---|---|
| 1 | Does A reproduce generation in unrestricted hours? | Fleet RMSE ≤ 11 %, MAE ≤ 7 %, \|bias\| ≤ 4 % of capacity, overall and every month. Limits from the [Norma Técnica](https://www.cne.cl/wp-content/uploads/2025/04/2025.03-PROGRAMACION-DE-LA-OPERACION.pdf), art. 2-93, for 48 h solar forecasts |
| 2 | Do A and B agree in clear hours? | Fleet MAE ≤ 7 % and \|bias\| ≤ 4 % |
| 3 | Does the monthly total match the registry, in the hours where the registry has an entry? | Total within 15 % |
| 4 | Is the gap in zero-price hours a property of the system or of the model? | See below |

Gate 1 also reports how many plants pass on their own. Most do not: use the fleet, or a plant with its own error next to it.

Gate 3 is weak by construction. The registry inherits the day-ahead forecast, so agreement rules out errors of units or clock. It does not
prove accuracy.

**Gate 4.** The design asked that the gap depend on system variables and not on model variables. Two tests implement it:

- *Placebo.* Small distributed plants (PMGD) see the same sun through the same model but do not appear in the registry. Gap in
  zero-price hours minus gap in hours above 30 USD/MWh, within the same plant, month and hour of day. It must be above zero for the plants
  in the registry, not distinguishable from zero for the rest, and the two 90 % intervals (days resampled) must not overlap.
- *Regression.* Price must explain more of the gap than clearness, zenith and temperature do, each added after the other.

The placebo was added after the design document and after a first look at 2026 data. It makes the gate harder, not easier.

**If any gate fails, the gap is called an unexplained gap, not curtailment.** The dataset has no column named `curtailment_mwh`
for that reason.

## Known limits

- **What gate 1 cannot see.** An error of 8 % in energy is only 3 to 4 % of capacity in the hours tested, so it passes. Gate 3 would also
  let it pass.
- **Gate 4 on the full period.** The control plants show a small negative gap whose interval excludes zero. It passed on 2026 alone and fails
  on 20 months: the model carries a bias that depends on price or on what goes with it. The limit was not moved.
- **Registry entries on days without output.** They are classed as `outage`, so they are left out of the registry comparison.

- **Plants with storage.** 21 plants share a connection with a battery. Charging lowers what they inject, and the sources do not say how much of
  it was already discounted. They stay in the dataset, flagged `storage_coupled`, and out of gates 3 and 4 and of the findings.
- **Summer middays.** Prices are near zero almost every day, so there are few unrestricted midday hours in summer with which to check the
  estimate. The matched figure in `findings.json` states what share of the energy has a control.
- **Other causes.** A gap at zero price can also come from a plant's own decision, a local network limit, testing, or a failure
  shorter than the filters detect. The data cannot separate them.
- **Placebo.** PMGD plants are smaller and more often fixed-tilt than plants in the registry. They control for sun and price, not for size.
- **Clock changes.** The source has 24 rows on days with 23 or 25 hours. The offset in force at noon is used for the whole day.
- **Unstable paging.** The day-ahead service repeats and drops about 2 % of rows between pages.
- **Not covered.** One plant (Jama) is excluded because its two units are reported under overlapping series, and plants missing from the
  public catalogue are not included.

## Siting

`siting.json` summarises the real marginal cost per busbar: hours a year at or below several prices, share of free hours by hour and
month, and the average price paid by a load that runs only the cheapest N hours a day. That last figure assumes perfect foresight;
`cost_8h_using_yesterday` runs the hours that were cheapest the day before. Prices are energy only: no transmission, capacity or
ancillary-service charges, and a new large load would move them.
