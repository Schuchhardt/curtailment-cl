# CEN API catalogue

What the project's accounts can read from the Coordinador Eléctrico Nacional (CEN), checked with real requests on 2026-12-27.
The machine-readable version, with fields and parameters, is [`curtailment_cl/ingest/catalogue.json`](../curtailment_cl/ingest/catalogue.json).

Sources: the public specs behind <https://portal.api.coordinador.cl/lista> and the SIP manual v2.0 (July 2023).
Where they disagree, the portal is newer. About 145 requests were spent, so most of the equipment registers were not tried.

| Service | Host | Key | works | empty | needs parameter | server error | unknown route | not probed | no access | write only |
|---|---|---|---|---|---|---|---|---|---|---|
| sip | `sipub.api.coordinador.cl` | `SIP_USER_KEY` | 57 | 39 | 3 | 9 | 3 | 89 | - | - |
| operacion | `operacion.api.coordinador.cl` | `OPERACION_USER_KEY` | 6 | 1 | - | - | 3 | 34 | - | - |
| planificacion | `planificacion.api.coordinador.cl` | `PLANIFICACION_USER_KEY` | 3 | - | - | 2 | - | 290 | - | - |
| medidas | `medidas.api.coordinador.cl` | `PRTME_USER_KEY` | 4 | - | - | - | - | 5 | - | - |
| mercados | `mercados.api.coordinador.cl` | - | - | - | - | - | - | - | - | 3 |
| cadena-pagos | `cadena-pagos.api.coordinador.cl` | - | - | - | - | - | - | - | 21 | 7 |
| portalweb | `portalweb.api.coordinador.cl` | - | - | - | - | - | - | - | 2 | - |

- **works**: returned rows. **empty**: accepted the request but had no rows for the date tried. Other dates may have data.
- **needs parameter**: works only with a key value that must be looked up first, or refused the parameters tried.
- **server error**: HTTP 500 or 502. **unknown route**: documented, but the gateway has no such route.
- **not probed**: documented and callable with `explore`, but not tried.
- **write only**: submits data to CEN. Never called.

## Use

Copy the variable names of `.env.example` into your environment. A key goes in the query as `user_key`, so never log a full URL.

```sh
python -m curtailment_cl.ingest.explore --list works
python -m curtailment_cl.ingest.explore demanda-neta startDate=2026-12-10 endDate=2026-12-10
python -m curtailment_cl.ingest.explore instrucciones-operacionales-cmg startDate=2026-12-10 endDate=2026-12-10 --max-rows 0 -o instructions.csv

curl "https://sipub.api.coordinador.cl/demanda-neta/v4/findByDate?user_key=$SIP_USER_KEY&startDate=2026-12-10&endDate=2026-12-10&page=1&limit=100"
curl "https://sipub.api.coordinador.cl/api/v2/recursos/demanda_sistema_real/?user_key=$SIP_USER_KEY&fecha=2026-03-15&limit=100"
```

`explore` stops at 1,000 rows unless told otherwise (`--max-rows 0` fetches everything). Nested answers read better with `--json`.

## Quirks

- **The first page is not the same everywhere.** `costo-marginal-real` and `costo-marginal-online` count from 0. The other SIP v3/v4 resources count from 1. On those, `page=0` answered 502 (`cmg-programado-pcp`, `generacion-real`, `potencia-transitada`) or repeated page 1 (`generacion-programada-pcp`, `instrucciones-operacionales-cmg`). Resources not listed here are assumed to count from 1. `CenClient.pages` counts from 0; `CenClient.rows` takes `first` from the catalogue.
- **Filters can be ignored.** Plant filters on `generacion-programada-pcp` have no effect. Check the rows before trusting a filter.
- **A programme day is a whole horizon.** One date of `generacion-programada-pcp` returned about 309,000 rows, around 7 days. Keep only the rows whose `fecha_hora` falls on the day wanted.
- **`limit` stops at 5,000** in v4. Larger values answer 502. The v2 resources give at most 100 rows per page, with `offset`.
- **Marginal cost is every 15 minutes** (`hra` 0-23, `min` 0/15/30/45). Average it to compare with hourly energy.
- **Some resources are very large.** Ask one day at a time. `potencia-activa-reactiva-unidad` holds about 5.9 million rows for one month.
- **HTTP 429 comes without `Retry-After`.** The manual says 60 requests an hour by default, but in practice one request every 8 s was accepted for long periods. Wait 20 s after a 429.
- **v2 is being phased out.** CEN has marked much of it as deprecated since July 2023. Its data end between 15 April and 15 June 2026, depending on the resource.
- **Personal data.** Several Operación resources include names of operators. Do not publish those rows.

## SIP, current resources (v3 and v4)

| Resource | Status | Needs | Rows seen | Project use and notes |
|---|---|---|---|---|
| `capacidad-instalada/v4/findByDate` | works | - | 1,205 | Candidate: entry into operation and capacity per plant. |
| `cargos-distribucion-etr/v4/findByDate` | works | startDate, endDate | 631,069 (2026-06-01 to 2026-06-30) | - |
| `centrales/v4/findByDate` | works | - | 1,362 | Candidate: plant master data (maximum power, own consumption, state). |
| `cmg-programado-pcp/v4/findByDate` | works | startDate, endDate | yes (2026-12-10) | Candidate: programmed price per busbar. page=0 answers 502. |
| `cmg-programado-pid/v4/findByDate` | works | startDate, endDate | 41,652 (2026-12-10) | - |
| `costo-combustible/v3/findAll` | server error | startDate, endDate | HTTP 502 (2026-03-15) | Marked "No vigente" by CEN. |
| `costo-marginal-online/v4/findByDate` | works | startDate, endDate | 159,168 (2026-12-10) | Candidate: price for the last days, before the real series is final. 15-minute values: hra 0-23, min 0/15/30/45. Pages start at 0. bar_transf filters by 17-character busbar code. |
| `costo-marginal-programado/v3/findAll` | server error | endDate, startDate | HTTP 500 (2026-12-10) | - |
| `costo-marginal-programado/v4/findAllHourly` | empty | date | 0 (date=2026-12-10) | - |
| `costo-marginal-proyectado/v3/findAll` | server error | starDate, endDate | HTTP 500 (03-2026) | Marked "No vigente" by CEN. |
| `costo-marginal-real/v4/findByDate` | works | startDate, endDate | yes (2026-03-15) | Price at each plant's busbar (price_usd_mwh, siting). 15-minute values: hra 0-23, min 0/15/30/45. Pages start at 0. bar_transf filters by 17-character busbar code. |
| `costos-marginales-online-8b/v4/findAll` | works | - | yes | - |
| `costos-marginales-reales/v3/findByDate` | unknown route | startDate, endDate | HTTP 404 (2026-03-15) | Replaced by costo-marginal-real/v4/findByDate. |
| `cotas-embalses-reales/v3/findAll` | server error | startDate, endDate | HTTP 500 (2026-03-15) | Marked "No vigente" by CEN. |
| `cotas-niveles-embalses-programado/v3/findAll` | server error | startDate, endDate | HTTP 500 (2026-03-15) | Marked "No vigente" by CEN. |
| `demanda-neta/v4/findByDate` | works | startDate, endDate | 24 (2026-12-10) | Candidate: system context (gross generation, renewables, net demand). |
| `demanda-programada-pcp/v4/findByDate` | works | startDate, endDate | 44,688 (2026-12-10) | - |
| `demanda-programada/v3/findAll` | server error | startDate, endDate | HTTP 500 (2026-03-15) | - |
| `demanda-proyectada/v3/findAll` | server error | startYear, endYear | HTTP 500 (startYear=2026, endYear=2026) | Marked "No vigente" by CEN. |
| `demanda-real-estimada/v4/findByDate` | works | startDate, endDate | 395,956 (2026-06-10) | - |
| `desviacion-generacion-programada/v3/findAll` | server error | startDate, endDate | HTTP 500 (2026-03-15) | - |
| `embalse-programado-pcp/v4/findByDate` | works | startDate, endDate | 1,848 (2026-12-10) | - |
| `embalse-real/v3/findByDate` | works | startDate, endDate | yes (2026-12-10) | - |
| `embalse-real/v3/findLast` | works | - | 10 | - |
| `energia-no-suministrada/v4/findByDate` | empty | startDate, endDate | 0 (2026-06-01 to 2026-06-30) | - |
| `flujo-programado-pcp/v4/findByDate` | works | startDate, endDate | 56,280 (2026-12-10) | Candidate: programmed line flows, to test congestion. |
| `flujo-programado-pid/v4/findByDate` | works | startDate, endDate | 52,260 (2026-12-10) | - |
| `generacion-programada-pcp/v4/findByDate` | works | startDate, endDate | yes (2026-12-10) | Day-ahead availability per plant (gate 4, forecast_mwh). A day returns the whole programme horizon (about 7 days), sorted by time. page=0 repeats page 1. Plant filters are ignored. |
| `generacion-programada-pid/v4/findByDate` | works | startDate, endDate | 176,928 (2026-12-10) | Candidate: intraday availability, to separate forecast error from curtailment. |
| `generacion-programada/v3/findAll` | server error | startDate, endDate | HTTP 500 (2026-03-15) | Marked "No vigente" by CEN. |
| `generacion-real-maxima-mensual/v3/findAll` | unknown route | startDate, endDate | HTTP 404 (2026-03-15) | - |
| `generacion-real/v3/findByDate` | works | startDate, endDate | yes (2026-03-15) | Alternative to the public CSV of hourly generation. Newest hour first, about 28,000 rows a day. page=0 answers 502. |
| `generacion-real/v3/getDailySum` | works | - | 7 (date=2026-12-10) | - |
| `indicador-desempeno-cpf/v4/findByDate` | empty | startDate, endDate | 0 (2026-06-01 to 2026-06-30) | - |
| `indicador-desempeno-ctf/v3/findByDate` | unknown route | startDate, endDate | HTTP 404 (2026-06-01 to 2026-06-30) | - |
| `indices-continuidad-fmik-ttik/v4/findByDate` | empty | startDate, endDate | 0 (2026-06-01 to 2026-06-30) | - |
| `instrucciones-operacionales-cmg/v4/findByDate` | works | startDate, endDate | 5,292 (2026-12-10 to 2026-12-12) | In use every month: dispatch instructions with their reason (ordered_mw, stated_available_mw, limited_share, order_zone). |
| `instrucciones-operacionales-sscc/v4/findByDate` | works | startDate, endDate | 1,112 (2026-12-10) | Candidate: plants held back for reserves. |
| `limitaciones-transmision/v4/findByDate` | works | startDate, endDate | 367 (2026-06-01 to 2026-06-30) | In use every month: limitations declared by power plants (limit_notice, limit_notice_mw). |
| `lineas-transmision/v4/findByDate` | works | - | 1,741 | - |
| `oferta-proyectada/v3/findAll` | needs parameter | startYear, endYear | HTTP 400 (2026-03-15) | Marked "No vigente" by CEN. |
| `potencia-activa-reactiva-unidad/v4/findByDate` | works | startDate, endDate | 5,863,522 (2026-06-01 to 2026-06-30) | Candidate: SCADA power per unit, to check hourly generation. Very large. |
| `potencia-transitada/v4/findByDate` | works | startDate, endDate | yes (2026-03-15) | In use on sample days (tools/check_line_flows.py): metered line flows. Rows can repeat within a page. page=0 answers 502. |
| `programas-mantenimiento-mayor/v4/findByDate` | works | startDate, endDate | 3 (2026-12-10) | Candidate: major maintenance per installation. |
| `pronostico-centrales-pasada/v4/findByDate` | works | startDate, endDate | 13,664 (2026-12-10) | - |
| `pronostico-erv/v4/findByDate` | empty | startDate, endDate | 0 (2026-12-10 to 2026-12-12) | Would be the official renewable forecast, but it is empty. Empty on 2025-06-10, 2026-03-15 and 2026-12-10/12. |
| `pronosticos-demanda-corto-plazo/v4/findByDate` | works | startDate, endDate | 3,336 (2026-12-10) | - |
| `pronosticos-demanda-mediano-plazo/v4/findByDate` | works | startDate, endDate | 48 (2026-12-10) | - |
| `punto-control/v3/findByDate` | works | startDate, endDate | yes (2026-06-01 to 2026-06-30) | - |
| `servicios-complementarios-programados-pcp/v4/findByDate` | works | startDate, endDate | 619,464 (2026-12-10) | - |
| `solicitudes-trabajo/v4/findByDate` | works | startDate, endDate | 13,285 (2026-06-01 to 2026-06-30) | In use every month: works declared by power plants (work_notice). |
| `stock-combustibles/v4/findByDate` | works | startDate, endDate | 8,790 (2026-06-01 to 2026-06-30) | - |
| `transferencia-economica-nacional/v4/findByDate` | empty | startDate, endDate | 0 (2026-06-01 to 2026-06-30) | - |
| `transformadores-2d/v3/findAll` | works | startDate, endDate | yes (2026-12-10) | - |
| `unidades-generadoras/v4/findByDate` | works | startDate, endDate | yes (2026-12-10) | Candidate: units per plant. |

Not probed: `cargos-distribucion-ar/v4/findByDate`, `costo-marginal-proyectado/v4/findByDate`, `demanda-programada-pid/v4/findByDate`, `demanda-proyectada/v4/findByDate`, `embalse-programado-pid/v4/findByDate`, `embalse-real/v3/findWeekly`, `generacion-actual/v3/getSumGeneration`, `generacion-maxima-mensual/v3/findAll`, `generacion-programada-sum/v3/getSumGeneration`, `generacion-real/v3/findAll`, `generacion-real/v3/getAnnualySum`, `generacion-real/v3/getMonthlySum`, `indicador-desempeno-csf/v4/findByDate`, `indicador-desempeno-ct/v3/findByDate`, `indicador-desempeno-edac/v3/findByDate`, `indicador-desempeno-prs/v3/findByDate`, `servicios-complementarios-programados-pid/v4/findByDate`, `sistema-mediano-hornopiren/v4/findByDate`, `sistema-mediano-punta-arenas/v4/findByDate`, `stock-combustible/v3/findAll`, `transferencia-economica-zonal/v4/findByDate`, `transformadores-3d/v3/findAll`, `transformadores-auxiliares/v3/findAll`, `transformadores-corrientes/v3/findAll`, `transformadores-potenciales/v3/findAll`, `transformadores-zigzag/v3/findAll`, `api/v2/recursos/contratos_de_suministro_vigentes_nombres/`, `api/v2/recursos/demanda_programada_llaves/`, `api/v2/recursos/generacion_programada_politicas/`, `api/v2/recursos/idd_control_secundario_frecuencia/`, `api/v2/recursos/idd_plan_recuperacion_servicio/`, `api/v2/recursos/infotecnica/centrales_tipos/`, `api/v2/recursos/infotecnica/empresas/`, `api/v2/recursos/infotecnica/empresas_giros/`, `api/v2/recursos/infotecnica/grupos/`, `api/v2/recursos/infotecnica/lineas/`, `api/v2/recursos/infotecnica/tramos/`, `api/v2/recursos/infotecnica/tramos_tipos/`, `api/v2/recursos/valorizacion_suelos_servidumbre/`, `api/v2/recursos/valorizacion_suelos_terrenos/`.

## SIP, legacy resources (v2)

Path prefix: `api/v2/recursos/`. All but the `infotecnica/` ones also have a `slices/` route that lists the key values it holds.

| Resource | Status | Needs | Rows seen | Project use and notes |
|---|---|---|---|---|
| `afluentes_de_embalses/` | works | fecha | 10 (fecha=2026-03-15) | - |
| `agua_caida/` | works | fecha | 13 (fecha=2026-03-15) | - |
| `balance_servicios_complementarios/` | empty | mes | 0 (mes=2026-01-01) | - |
| `capacidad_disponible_sistema_dedicado/` | empty | año | 0 (año=2025) | - |
| `cargos_uso_sistemas_de_transmision/` | empty | mes | 0 (mes=2026-01-01) | - |
| `contratos_de_suministro_vigentes/` | needs parameter | suministrador_mnemotecnico | key values available | Take suministrador_mnemotecnico from contratos_de_suministro_vigentes/slices/ (77 values). |
| `control_de_frecuencia/` | empty | mes | 0 (mes=2026-01-01) | - |
| `control_de_tension/` | empty | mes | 0 (mes=2026-01-01) | - |
| `costo_marginal_llaves/` | empty | llave_id | 0 | Take llave_id from costo_marginal_llaves/slices/ (0 values). |
| `costo_marginal_programado/` | works | fecha | 5,904 (fecha=2026-03-15) | - |
| `costos_marginales_esperados/` | works | mes | 9 (mes=2026-01-01) | - |
| `costos_marginales_reales/` | empty | fecha | 0 (fecha=2026-03-15) | Empty for 2026-03-15; use costo-marginal-real/v4. |
| `costos_servicios_complementarios/` | empty | mes | 0 (mes=2026-01-01) | - |
| `costos_stock_combustibles/` | empty | fecha_de_vigencia | 0 (fecha_de_vigencia=2026-03-15) | - |
| `cotas_afluentes_embalses_programado/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `cotas_embalses/` | works | fecha | 288 (fecha=2026-03-15) | - |
| `cotas_embalses_maximas_minimas/` | empty | nombre_embalse | 0 | Take nombre_embalse from cotas_embalses_maximas_minimas/slices/ (0 values). |
| `demanda_maxima_coincidente_sistemas_zonales/` | empty | año | 0 (año=2025) | - |
| `demanda_programada_barra/` | works | fecha | 5,904 (fecha=2026-03-15) | - |
| `demanda_programada_sistema/` | works | fecha | 24 (fecha=2026-03-15) | - |
| `demanda_proyectada/` | works | año | 28 (año=2025) | - |
| `demanda_sistema_real/` | works | - | 24 (fecha=2026-03-15) | - |
| `desviacion_generacion_grupo_reporte/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `dolar_peso/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `energia_no_suministrada/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `estudios_impacto_ambiental/` | empty | mitigacion_ambiental_mnemotecnico | 0 (mitigacion_ambiental_mnemotecnico=1) | The manual names the filter "mes"; the service needs the mitigation code. |
| `flujos_esperados/` | empty | mes | 0 (mes=2026-01-01) | - |
| `generacion_centrales/` | works | fecha | 29,088 (fecha=2026-03-15) | - |
| `generacion_programada/` | works | fecha | 37,272 (fecha=2026-03-15) | - |
| `generacion_programada_llaves/` | works | key_id | yes (key_id=11495) | Take key_id from generacion_programada_llaves/slices/ (1715 values). |
| `generacion_programada_sistema/` | works | fecha | 24 (fecha=2026-03-15) | - |
| `idd_control_primario_frecuencia/` | empty | mes | 0 (mes=2026-01-01) | - |
| `idd_control_tension/` | empty | mes | 0 (mes=2026-01-01) | - |
| `indice_indisponibilidad_generacion/` | empty | mes | 0 (mes=2026-01-01) | - |
| `indice_indisponibilidad_transmision/` | empty | mes | 0 (mes=2026-01-01) | - |
| `indices_continuidad_fmik_ttik/` | empty | mes | 0 (mes=2026-01-01) | - |
| `informacion_puntos_de_control/` | empty | mes | 0 (mes=2026-01-01) | - |
| `infotecnica/barras/` | works | - | 4,848 | - |
| `infotecnica/centrales/` | works | - | 1,387 | - |
| `infotecnica/subestaciones/` | works | - | 1,453 | - |
| `inyecciones_barra/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `niveles_cortocircuito_esperados/` | empty | año | 0 (año=2025) | - |
| `plan_obras_generacion/` | works | año | 6 (año=2025) | - |
| `potencia_transitada/` | works | fecha | 6,384 (fecha=2026-03-15) | - |
| `programas_de_mantenimiento/` | empty | fecha_actualizacion | 0 (fecha_actualizacion=2026-03-15) | The manual writes "fecha_actualización"; the service only accepts it without the accent. |
| `programas_de_reservas/` | empty | fecha | 0 (fecha=2026-03-15) | The manual names the filter "mes"; the service only accepts "fecha". |
| `retiros_barras/` | empty | fecha | 0 (fecha=2026-03-15) | - |
| `tiempo_reestablecimiento_servicio/` | needs parameter | estudio_analisis_de_falla | key values available | Take estudio_analisis_de_falla from tiempo_reestablecimiento_servicio/slices/ (547 values). |
| `transferencia_energia/` | empty | mes | 0 (mes=2026-01-01) | - |
| `transferencia_potencia/` | empty | mes | 0 (mes=2026-01-01) | - |
| `uso_esperado_sistemas_zonales/` | empty | año | 0 (año=2025) | - |
| `contratos_de_suministro_vigentes/slices/` | works | - | 77 | - |
| `costo_marginal_llaves/slices/` | empty | - | 0 | - |
| `cotas_embalses_maximas_minimas/slices/` | empty | - | 0 | - |
| `generacion_programada_llaves/slices/` | works | - | 1,715 | - |
| `tiempo_reestablecimiento_servicio/slices/` | works | - | 547 | - |

## Operación

| Resource | Status | Needs | Rows seen | Project use and notes |
|---|---|---|---|---|
| `mantenimiento-mayor/v1` | works | - | 6,851 | Candidate: maintenance requests with plant, state and dates. Rows include names of staff: do not publish them. |
| `operativos/v1/estados` | works | - | 21 | - |
| `opreal-nodos/v4/getAllByPage` | works | - | 7,529 | - |
| `reduccion/v1/consumo` | unknown route | - | HTTP 404 | - |
| `reduccion/v1/generacion` | unknown route | - | HTTP 404 | Generation reductions as declared in the operator's log. The most relevant one for this project. In the portal spec, but the gateway answers "No Mapping Rule matched". |
| `reportes/v3/deviation` | empty | - | 0 (date=2026-12-10) | 404 "report in this date not be approved" when the day has no approved report. |
| `reportes/v3/generation` | works | - | 6 (date=2026-12-10) | - |
| `servicios-complementarios/v1` | works | initDate, endDate | 260 (initDate=2026-12-10, endDate=2026-12-10) | Candidate: reserve instructions per unit. The spec says pageSize=-1 returns everything. Rows include user names: do not publish them. |
| `servicios-complementarios/v1/unidades-generadoras-sscc` | unknown route | - | HTTP 404 | - |
| `topologia/v3/reportgroup/{infotecnica_id}` | works | infotecnica_id | 1 (infotecnica_id=2002) | - |

Not probed: `conexion/v1/derivacion`, `conexion/v1/derivacion/extended`, `conexion/v1/derivacion/extended/{id}`, `conexion/v1/derivacion/{id}`, `giros/v1`, `giros/v1/{id}`, `net-power/v1/`, `opreal-nodos/v4/getType`, `proyectos/v1`, `proyectos/v1/completitud-calidad`, `proyectos/v1/completitud-calidad/empresas`, `proyectos/v1/completitud-calidad/estudio-pes-anexos`, `proyectos/v1/completitud-calidad/instalaciones`, `proyectos/v1/completitud-calidad/{id}`, `proyectos/v1/{id}`, `reportes/v3/cne`, `servicios-complementarios/v1/interruptores-sscc`, `servicios-complementarios/v1/panos-sscc`, `servicios-complementarios/v1/reactores-sscc`, `servicios-complementarios/v1/subestacion-sscc`, `servicios-complementarios/v1/tramos-sscc`, `topologia/v3/energygen/{infotecnica_id}`, `topologia/v3/fuelcons/{infotecnica_id}`, `topologia/v3/plantcompany/{infotecnica_id}`, `topologia/v3/plantowner/{infotecnica_id}`, `topologia/v3/progsen/{infotecnica_id}`, `tramos/v1`, `tramos/v1/tipos`, `tramos/v1/tipos/{id}`, `tramos/v1/trampas-ondas`, `tramos/v1/trampas-ondas/{id}`, `tramos/v1/{id}`, `unidades-generadoras/v1`, `unidades-generadoras/v1/{id}`.

## Planificación (Infotécnica registers)

| Resource | Status | Needs | Rows seen | Project use and notes |
|---|---|---|---|---|
| `activos-web/centrales/v2/extendida` | works | - | 1,394 | - |
| `activos/centrales/v1` | works | - | 1,387 | Candidate: plant master data (location, net capacity, own consumption). pageSize=2000 returns every plant at once. |
| `activos/potencia-neta/v1/` | server error | id | HTTP 502 | - |
| `activos/proyectos/v1/` | server error | - | HTTP 502 | - |
| `activos/unidades-generadoras/v1` | works | - | 1,633 | Candidate: units, technology and connection. |

Not probed: 290 more routes for busbars, lines, substations, transformers, protection and so on, most of them in both v1 and v2. See `--list planificacion`.

## Medidas (PRTME, billing meters)

| Resource | Status | Needs | Rows seen | Project use and notes |
|---|---|---|---|---|
| `medidas-v2/channel` | works | - | 4 | - |
| `medidas-v2/coordinators` | works | - | 1,087 | - |
| `medidas-v2/measurement` | works | channelId, measurePointId, period, endPeriod | 1 (channelId=1,3, measurePointId=417_066_BT1_ESC, period=202611010000, endPeriod=202611020000) | Candidate: billing meters, to find hours that the hourly generation file has as zero by mistake. Compared once, on a sample, in December 2026. endPeriod is missing from the spec but required. Times are YYYYMMDDHHMM. Channels 1 and 3 are active energy (kWh) in the two directions, 15-minute intervals labelled by their start, nested in the field measurement: use --json. The service calls 1 withdrawal and 3 injection, but at most large plants the output is in channel 1: compare the totals. A month without data answers 404; data were found from December 2025 on. Behind a shared connection the meter also has the battery. The meter is named by measurement-point/all. The whole month comes back even when an hour is asked for. |
| `medidas-v2/measurement-point/all` | works | - | 6,945 | Finds the meter of each plant, by name: there is no plant id. Ten rows a page, whatever pageSize says. |

Not probed: `medidas-v2/canales`, `medidas-v2/coordinados`, `medidas-v2/measurement-point`, `medidas-v2/medidas/{periodo}`, `medidas-v2/puntomedidas/{idCoordinado}`. These are the older version of the same service.

## What remains unusable, and what to ask CEN

Send these through the CEN help desk (mesa de ayuda), naming the account that owns the keys.

1. **Generation reductions (Operación).** Ask CEN to enable `GET /reduccion/v1/generacion` and `/reduccion/v1/consumo` for our Operación key. They are in the portal's public spec, but the gateway answers 404 "No Mapping Rule matched". Ask also for a date filter, because the spec only offers `id`, `idIn` and `page`. This matters most: it would be a second official source on reductions.
2. **Renewable forecast (SIP).** `pronostico-erv/v4/findByDate` answers 200 with no rows on every date tried. Ask from which date it is published, and whether the account lacks permission.
3. **Net power and projects (Planificación).** `/activos/potencia-neta/v1/` and `/activos/proyectos/v1/` answer 502. Report the fault. `activos/centrales/v1` has the net capacity meanwhile.
4. **Reserve registers and indicators.** Ask CEN to enable `/servicios-complementarios/v1/unidades-generadoras-sscc` (Operación) and `/indicador-desempeno-ctf/v3/findByDate` (SIP). Both give the same "No Mapping Rule matched".
5. **Portal Web key.** `portalweb.api.coordinador.cl` rejects it as a bearer token, the method in its spec (403 "Authentication failed"). Ask how a token is obtained.
6. **"Utilidades" and "BDUC" keys.** The portal has no documentation for them. Ask for the host and the spec, or whether they are for internal use only. They were not tried.
7. **Quota.** Ask for the real limit of the SIP key, and for a higher one if two years must be downloaded again.

No request is needed for these:

- **Mercados** only receives forecasts from generators, so it has nothing to read.
- **Cadena de Pagos** is the billing platform for market participants. It uses its own login and is not relevant here.
- **The v3 `findAll` routes that answer 500** are marked "No vigente" by CEN or replaced by v4 resources.
