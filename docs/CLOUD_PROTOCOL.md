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
