# Source files of the history (January 2022 to March 2025)

The scripts used on 28 and 29 December 2026 to download the files in `data/history/raw/`. They ran once, are written for that purpose and are kept so that the
data can be traced. The model, the gates and the published files are in `curtailment_cl/history.py`. `W` is any working folder outside the repository.

| Script | What it does |
|---|---|
| `nsrdb_download.py W <year>` | NSRDB series of every plant cell, from the open copy in AWS, no key. Needs `W/coords.npy`: the `coordinates` dataset of the 2025 file. Hours per year |
| `nsrdb_convert.py W` | 10-minute values to hourly means, in the format of `data/raw/irradiance` |
| `weather.py` | NASA POWER temperature and wind |
| `registry.py W` | Official registry. Needs `W/reg2022.txt`, `reg2023.txt`, `reg2024.txt`: the workbook links of the operator's page of each year |
| `generation_page.js <year> <month> <file>` | Real generation, one month (`ene`, `feb`...). The portal can take several minutes: use one session at a time |
| `generation_check.py W` | Copies the months in `W/gen/` after checking that no day is missing |
| `renamed_plants.py` | Plants with two generation series, and whether they overlap |
| `prices_page.js busbars.json <folder> <months...>` | Hourly marginal cost up to 14 July 2024, from the operator's historic page |
| `prices_historic.py <folder> <marginal_cost folder>` | Matches busbars by official name (`official_names.json`) and converts them |
| `prices_service.py` | Marginal cost from August 2024, from the operator's service. Needs `SIP_USER_KEY` |

`data/history/raw/` also needs `plants.json` from `data/raw/` and a link to `data/raw/forecast`, which holds the busbar of each plant. 15 to 31 July 2024 have no price in this series.

Then: `python -m curtailment_cl.history build`, `gates` and `publish`. The build took close to five hours.
