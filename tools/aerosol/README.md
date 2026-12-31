# Study of aerosols and water vapour under a clear sky (December 2026)

The scripts behind [`docs/INVESTIGACION_AEROSOLES.md`](../../docs/INVESTIGACION_AEROSOLES.md). They change no estimate. Rules: [`docs/AEROSOL_PROTOCOL.md`](../../docs/AEROSOL_PROTOCOL.md).

Run them from the root of the repository. `work/rel/` holds the files of the dataset release v1.2 (`curtailment-cl-v1.2.parquet`, `plants.parquet`); keep `work/` out of git.
No key is needed. Extra packages: `omfiles fsspec s3fs aiohttp h5py`. Results are written as JSON to `work/aero/`.

| Order | Script | What it does |
|---|---|---|
| 1 | `weather_download.py` | Aerosols (CAMS), water vapour, temperature, cloud cover and rain (ERA5), up to November 2026. About 4 minutes; if it stops, run it again and it goes on |
| 2 | `nsrdb_download.py ghi`, `nsrdb_download.py dni` | Global and direct irradiance of NSRDB, April to December 2025. Under a minute each |
| 3 | `base.py` | Hours used, clearness, error of version 4, blocks and weather of each hour |
| 4 | `effect.py` | Effect of each variable, thin cloud, the days before, and what it means for the gap (questions 1, 2, 4 and 5) |
| 5 | `satellites.py` | Open-Meteo against NSRDB by aerosol and water vapour (question 3) |
| 6 | `candidate.py` | Score of a correction on development blocks (question 6) |
