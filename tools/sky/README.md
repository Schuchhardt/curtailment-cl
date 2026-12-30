# Study of clouds and weather on the satellite irradiance (December 2026)

The scripts behind [`docs/INVESTIGACION_NUBES.md`](../../docs/INVESTIGACION_NUBES.md). They change no estimate. Rules: [`docs/SKY_PROTOCOL.md`](../../docs/SKY_PROTOCOL.md).

Run them from the root of the repository. `work/rel/` holds the files of the dataset release v1.0 (`curtailment-cl-v1.0.parquet`, `plants.parquet`); create `work/sky/w` too, and keep `work/` out of git.
No key is needed. Extra packages: `omfiles fsspec s3fs aiohttp h5py`.

| Order | Script | What it does |
|---|---|---|
| 1 | `base.py` | Hours used, clearness, error of version 4 and the split by blocks |
| 2 | `nsrdb_ghi.py`, `satellites.py` | GHI of NSRDB at the 497 cells, April to December 2025, against Open-Meteo by clearness (question 1) |
| 3 | `no_curve.py <part> <parts>`, `curve_effect.py` | Version 4 with and without the cloud curve (question 2). About 25 minutes with 4 parts |
| 4 | `after_curve.py` | Error left by zone and clearness, and what it means for the gap (questions 3 and 7) |
| 5 | `weather_download.py <part> <parts>`, `weather_effect.py` | Clouds by height, water vapour and temperature (ERA5) and aerosols (CAMS); their effect (questions 4 to 6). Use 12 parts |
