# Protocol for covering all of Chile (written before any national result)

Version 2 covers 101 plants in Antofagasta and Atacama. Version 3 covers every solar plant in operation in the Coordinador's catalogue that
has a usable position and a generation series. These rules were fixed before the model ran on the new plants.

1. **The model does not change.** Same physics, designs, calibration and thresholds as version 2. The estimates of the plants already covered
   must come out identical; a check compares them.
2. **The gates do not change** their limits or conditions. They run on the whole fleet, and that result decides the wording: unless the four
   pass, no difference is called curtailment.
3. **Zones are published next to the total**, because errors of opposite sign in two zones can cancel out in the sum. Four zones, by region:
   Norte Grande (Arica y Parinacota, Tarapacá, Antofagasta), Norte Chico (Atacama, Coquimbo), Centro (Valparaíso, Metropolitana, O'Higgins,
   Maule) and Sur (Ñuble to Los Ríos). Same limits. A zone that fails is shown as failing even if the country passes.
4. **Clear sky.** Gates 2 and 4 compared the sun with a clear sky at 1,200 m and a fixed desert turbidity. That is wrong at 100 m in a central
   valley, so altitude and monthly turbidity now come from the tables in pvlib, for every plant. It selects hours; it never enters an estimate.
5. **Plants with a battery** are those with a battery series of the same name in the generation file, at any time in the period. The rule
   returns all the plants flagged in version 2 and adds Uribe Solar in the north.
6. **Positions.** Four plants whose catalogue position falls outside their region are left out. PFV Las Salinas has none in the catalogue
   and uses the one in [Global Energy Monitor](https://www.gem.wiki/Las_Salinas_(Chile)_solar_farm).
7. **Price south of the lines.** The Polpaico check of the congestion split only makes sense for plants north of it (latitude above -32).
8. **Not a clean test.** The northern months were already seen in version 2. The new plants were not, in any month. December 2026 remains the
   next clean test for all.

What could go wrong, stated in advance: the satellite is less reliable under broken cloud than over the desert, and most of the new plants are
small ones that receive no curtailment orders, so the control group becomes mostly central and southern while the plants in the registry stay
mostly northern. Gate 4 then compares two groups with a different climate; the zone table shows whether that matters.

## Result (added afterwards)

- 723 plants, 12.2 GW. The estimates of the 101 plants of version 2 are identical.
- **Gate 1 fails** (April 2025, bias 4.82), **gates 2 and 3 pass, gate 4 fails**. No difference is called curtailment.
- The risk stated above did happen. The control plants show −2.16 % of capacity (−2.65 to −1.75). Their gap in energy includes zero in the two
  northern zones and does not in Centro (−121 GWh) and Sur (−15 GWh). A model that treats cloud better is the next step, to be tested on
  December 2026.
- One mistake was found by the comparison with version 2 and fixed before the final run: a repeated day in the generation file was added twice.
