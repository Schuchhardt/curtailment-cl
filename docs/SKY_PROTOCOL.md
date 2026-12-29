# Protocol for the effect of clouds and weather on the satellite irradiance (written on 29 December 2026, before any result)

The question: can clouds or weather distort the satellite irradiance behind the estimate, by how much, and how much of the unexplained gap could that account for?

This is a measurement. **It changes no estimate, limit, gate, hour class or published figure.** Version 4 stays frozen until December 2026 has been run.

## What was already known

- [CLOUD_PROTOCOL.md](CLOUD_PROTOCOL.md): the satellite reads too high under cloud. One curve for the whole country, by clearness, was adopted. The control gap of Norte Chico got worse with it.
- [SITE_PROTOCOL.md](SITE_PROTOCOL.md) and [INVESTIGACION.md](INVESTIGACION.md): 62 % of the remaining error of 178 development plants falls under a clear sky. A curve by type of cloud was left as a next step.
- All the months and all the blocks have been seen in total. Nothing here is a clean test.

## Definitions

- **Clearness**: satellite GHI over the clear-sky GHI of `clear_sky_ghi`. Bins: under 0.3, 0.3 to 0.5, 0.5 to 0.7, 0.7 to 0.85, over 0.85. The last one is called clear and the rest cloudy.
- **Error**: estimate minus output, % of observed capacity, in unrestricted hours with the zenith under 80°.
- **Bands**: 90 %, days resampled.
- **Matched**: against hours of the same plant, month and hour of day.
- **Weather that no plant, price or registry touches**: cloud cover by height (low, middle, high), water vapour and temperature from ERA5; aerosol optical depth from CAMS. Both from the open Open-Meteo archive.
- Development and test blocks as in CLOUD_PROTOCOL.md. The curve was learned on development blocks.

## Questions, and what would answer each

1. **Is the excess in the satellite, or in the plants?** A second satellite product, NSRDB, is compared with Open-Meteo at the same cells, April to December 2025, by clearness, with no plant involved.
   **Prediction:** under cloud NSRDB gives less sun than Open-Meteo, and about the same under a clear sky. If not, the curve may be correcting something in the plants. Grouping by the clearness of either product
   favours a difference by itself (regression to the mean), so it is grouped by each one and by the mean of both, and the three are reported.
2. **How much does the correction weigh?** Version 4 is computed again with and without the curve, calibration included, for all plants: available energy, and the gap in zero-price hours without a registry entry.
3. **What is left after the curve?** Error by zone and clearness, on test blocks, which took no part in learning it, and on development blocks next to them.
   A zone and bin has an error left if its band excludes zero in both parts, with the same sign.
4. **Does the type of cloud matter, at the same clearness?** Cloudy hours in which ERA5 puts most cover in the low layer against those in which it is in the high one (cover of one at least 50 % and the other under 20 %).
   Error minus the mean error of its zone, clearness bin and sun height (under 20°, 20 to 40°, over 40°). **Prediction:** more excess with high cloud, which the visible channel sees poorly. Confirmed if the
   difference between both types excludes zero in both parts of the split, with the same sign.
5. **Clouds that the satellite does not see.** Hours it calls clear with ERA5 cover over 80 %, against clear hours with cover under 20 %, matched. **Prediction:** a positive error.
6. **Other weather, under a clear sky.** Matched, highest against lowest third of aerosol, water vapour and temperature within each group. **Prediction:** more aerosol, more excess. No prediction for the rest.
7. **What it means for the gap.** For the comparable plants in the registry, zero-price hours without an entry:
   - a. Share of the 377 GWh that falls under a clear sky, by clearness bin. Clouds cannot explain that share through the irradiance, unless question 5 says the satellite misses them.
   - b. Energy that the remaining error by clearness would explain: the ratio of output to estimate in unrestricted hours by zone, sun height and clearness, against the ratio by zone and sun height alone, applied
     to the estimate of the zero-price hours. Cells with under 50 hours use the whole country. With a band. The same for the control plants.

Questions 1 to 7 were chosen at once. A pattern that shows up later is written down as not predicted. The result is published whatever it says. If it points to a correction, that is another protocol, after December 2026.
