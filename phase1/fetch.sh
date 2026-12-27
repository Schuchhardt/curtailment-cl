#!/usr/bin/env bash
# Phase 1 inputs: one plant (Campos del Sol), Jan-Jul 2026. No API key needed.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p data
U=https://www.coordinador.cl/wp-content/uploads/2026
R=Reducciones-de-Energia-Eolica-Solar-Hidro-en-el-SEN
get(){ curl -fsSL --retry 4 --retry-all-errors -m 90 -o "$1" "$2"; }
P="latitude=-27.053&longitude=-69.917"
O="https://satellite-api.open-meteo.com/v1/archive?$P&timezone=UTC&models=satellite_radiation_seamless&hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation"
get data/irradiance_1.json "$O&start_date=2025-12-28&end_date=2026-03-31"
get data/irradiance_2.json "$O&start_date=2026-04-01&end_date=2026-08-01"
get data/weather.json "https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=T2M,WS10M&community=RE&$P&start=20260101&end=20260802&format=JSON&time-standard=UTC"
for m in 01:03:Enero 02:03:Febrero 03:05:Marzo 04:05:Abril 05:07:Mayo 06:07:Junio 07:08:Julio; do
  IFS=: read -r n folder name <<<"$m"
  get "data/registry_$n.xlsx" "$U/$folder/${R}_$name-26-PE-PFV_Publicar.xlsx"
done
node download_marginal_cost.js data/marginal_cost.xlsx
printf '%s\n' ene:01 feb:02 mar:03 abr:04 may:05 jun:06 jul:07 |
  xargs -P 4 -I{} sh -c 'm={}; node ../phase0/download_generation.js "${m%:*}" "data/generation_${m#*:}.csv"'
# The public page preselects the latest year, so fail loudly once that is no longer 2026.
for f in data/generation_*.csv; do sed -n 2p "$f" | grep -q '^2026;' || { echo "$f is not 2026" >&2; exit 1; }; done
