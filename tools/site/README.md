# Study of wind, hills, trees and buildings (December 2026)

The scripts behind `docs/INVESTIGACION.md`, `web/public/research.json` and `web/public/surroundings.json`, kept as they ran. They change no estimate. Rules: `docs/SITE_PROTOCOL.md`.

Run them from the root of the repository. `work/rel/` holds the files of the dataset release (`curtailment-cl-v1.0.parquet`, `plants.parquet`, `findings.json`) and `work/site/` the results; create
`work/site/g` too, and keep `work/` out of git. No key is needed. Extra packages: `rasterio duckdb shapely omfiles fsspec s3fs pvlib`.

| Order | Script | What it does |
|---|---|---|
| 1 | `base.py` | Hours used, error of version 4 and the split by blocks |
| 2 | `outlines.py`, `buildings.py` | Outlines of solar plants and buildings, from Overture Maps |
| 3 | `terrain.py`, `terrain_effect.py` | Horizon of each plant out to 40 km, from Copernicus GLO-30; error by share of the hour with the sun hidden |
| 4 | `near.py <part> 4` (0 to 3), `near_effect.py` | Shade from trees (canopy height, Meta and WRI) and buildings within 200 m; error by shaded share |
| 5 | `gusts_download.py <part>` (0 to 3), `gusts_join.py`, `gusts_effect.py` | Hourly ERA5 gusts from the open Open-Meteo archive; output by gust |
| 6 | `candidates.py`, `candidate_late.py` `<part> <parts> dev <candidates>` | The four candidates. The second also runs the hours of the gap (`gap` in place of `dev`) |
| 7 | `loss.py`, `where_error_is.py` | Share of a clear year that is hidden; where the remaining error is |
| 8 | `results.py` | Writes the two files of the site |
