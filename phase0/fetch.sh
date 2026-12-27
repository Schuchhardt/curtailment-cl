#!/usr/bin/env bash
# Throwaway Phase 0 fetcher. Everything here is public and needs no API key.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p data/prg
U=https://www.coordinador.cl/wp-content/uploads
R=Reducciones-de-Energia-Eolica-Solar-Hidro-en-el-SEN
get(){ curl -fsSL --retry 3 -m 90 -o "$1" "$2"; }
get data/registry_2026_02.xlsx "$U/2026/03/${R}_Febrero-26-PE-PFV_Publicar.xlsx"
get data/registry_2026_03.xlsx "$U/2026/05/${R}_Marzo-26-PE-PFV_Publicar.xlsx"
# The only February/March 2026 daily programs found under this URL pattern:
for d in 20260201:2026/01 20260202:2026/02 20260211:2026/02 20260220:2026/02; do
  day=${d%%:*}
  get "data/prg/$day.zip" "$U/${d##*:}/PROGRAMA$day.zip" 2>/dev/null || get "data/prg/$day.zip" "$U/2026/01/PROGRAMA$day.zip"
  unzip -qo "data/prg/$day.zip" 'PRG*' -d data/prg
done
node download_generation.js feb data/generation_2026_02.csv &
node download_generation.js mar data/generation_2026_03.csv &
wait -n; wait -n
