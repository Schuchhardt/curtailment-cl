# vertimiento-cl

**¿Cuánta energía solar podían generar las centrales de Chile?** Una estimación independiente, hora a hora, de la energía solar disponible en cada central, comparada con lo que realmente inyectó a la red y con los registros oficiales de reducciones. [English below](#english)

La diferencia entre la energía disponible estimada y la inyectada es una **brecha**. No es necesariamente un vertimiento: también puede venir de fallas, de decisiones de la central o de errores del modelo. Por eso cada cifra lleva su banda de incertidumbre y se publican las pruebas de validación, también cuando no pasan.

Sitio: <https://vertimiento.cl>. Proyecto independiente, sin afiliación con el Coordinador Eléctrico Nacional.

<!-- results:es:start -->
**723 centrales, 12,2 GW de capacidad observada, 2025-04 a 2026-11.** En las horas sin restricción, el modelo reproduce la generación de la flota con un error medio de 2,3 % de la capacidad.

| Error en horas sin restricción, % de la capacidad | Horas | RMSE | MAE | Sesgo |
|---|---|---|---|---|
| Límite | | 11,0 | 7,0 | ±4,0 |
| Flota | 1.962 | 3,2 | 2,3 | 1,6 |
| Flota, solo mediodía (horas 11 a 16) | 796 | 3,9 | 3,1 | 2,7 |
| Norte Grande (Arica a Antofagasta): 76 centrales | 1.599 | 4,6 | 3,3 | 1,7 |
| Norte Chico (Atacama y Coquimbo): 117 centrales | 1.654 | 4,5 | 3,2 | 1,8 |
| Centro (Valparaíso a Maule): 435 centrales | 2.768 | 3,2 | 2,4 | 1,5 |
| Sur (Ñuble a Los Ríos): 95 centrales | 2.603 | 3,7 | 2,7 | 1,2 |

Una central suelta se equivoca más: MAE mediano de 5,9 %. 503 de 723 cumplen los tres límites por sí solas.

| Prueba de validación | Resultado |
|---|---|
| 1. ¿El modelo reproduce la generación cuando no hay restricciones? | **no pasa** (1 de 20 meses fuera del límite: 2025-04 (sesgo 4,93 %)) |
| 2. ¿Un segundo método, que no usa radiación, obtiene resultados similares? | pasa (MAE 4,0 %, sesgo -1,9 %; criterio redefinido en la versión 2: con el anterior no pasa) |
| 3. ¿Los resultados son consistentes con el registro oficial? | pasa |
| 4. ¿La diferencia observada se relaciona con las condiciones del sistema? | pasa (centrales de control: -0,14 [-0,38; 0,17] % de la capacidad; debía incluir el cero) |

**Como no pasan las cuatro, ninguna diferencia se presenta como vertimiento.**
<!-- results:es:end -->

**Antes de abril de 2025** hay una serie aparte, de enero de 2024 a marzo de 2025, con otro producto satelital (NSRDB). Pasa el error de flota y el contraste con el registro, pero falla la prueba de control, así que solo sirve para las horas con registro. 2022 y 2023 también se calcularon y no se publican: la estimación da 33 % y 36 % más que el registro, sobre el límite de 15 %. Reglas y resultados: [docs/HISTORY_PROTOCOL.md](docs/HISTORY_PROTOCOL.md).

**¿Y si fue el viento, un cerro o un árbol?** Lo medimos en todas las centrales. En las horas de precio cero sin reducción registrada, el viento podría explicar unos 7 GWh y los cerros 0,2, de una diferencia que entonces era de 377 GWh; hoy es de 361, porque sacamos una central con batería. Ninguna corrección cumplió las reglas fijadas antes, así que la estimación no cambió. Informe completo, con los estudios que revisamos: [docs/INVESTIGACION.md](docs/INVESTIGACION.md).

**¿Y si fueron las nubes?** El satélite ve sol de más bajo las nubes, y un segundo producto satelital lo confirma. El modelo ya lo corrige, con un costo: con cielo despejado la estimación queda 1,5 puntos de capacidad alta. El 98 % de esos 361 GWh ocurre con cielo despejado, así que el error bajo las nubes no los explica. Informe: [docs/INVESTIGACION_NUBES.md](docs/INVESTIGACION_NUBES.md).

**¿Y los aerosoles y la humedad?** Con cielo despejado, un día cargado de cualquiera de los dos deja la estimación entre 0,6 y 0,8 puntos de capacidad más alta. Juntos podrían explicar unos 8 de los 361 GWh. Corregirlos casi no reduce el error y empeora el del mediodía, así que la estimación no cambió. Informe: [docs/INVESTIGACION_AEROSOLES.md](docs/INVESTIGACION_AEROSOLES.md).

## El método en cuatro pasos

1. **Estimamos la radiación solar** de cada hora en cada central, con información satelital corregida bajo las nubes.
2. **Calculamos cuánto podía producir cada central** con un modelo físico que considera la temperatura, el viento y su diseño: seguidor o fijo, inclinación y potencia de los paneles. El diseño se ajusta con horas sin restricción, siempre de otros meses.
3. **Comparamos con lo que realmente inyectó** y con el registro del Coordinador, con banda de incertidumbre.
4. **Comprobamos si la diferencia es confiable** con cuatro pruebas de validación. Si una falla, la diferencia se llama brecha no explicada, no vertimiento.

El detalle está en [METHOD.md](METHOD.md) (en inglés, donde las pruebas se llaman *gates*).

## Qué puedes hacer con esto

| Quiero… | Usa |
|---|---|
| Ver una central o la flota en pantalla | [Visor web](web/README.md) |
| Preguntarle al dataset desde Claude u otro asistente | [Servidor MCP](mcp/README.md) |
| Saber dónde y cuándo la energía cuesta casi cero | `data/siting.json`, el visor o la herramienta `siting_rank` del MCP |
| Bajar cualquier recurso de las API del Coordinador | [Catálogo de API](docs/API_CATALOGUE.md) y `python -m curtailment_cl.ingest.explore --list` |
| Reconstruir todo desde cero | Los pasos de abajo |

## Probar sin key, con la muestra

El repositorio trae ocho centrales de prueba. El sol y los precios son reales; la energía y el registro son inventados, así que sus resultados no dicen nada del sistema chileno.

```sh
uv sync && mkdir -p data
cp -r fixtures/hourly fixtures/plants.parquet fixtures/plants.csv data/
uv run curtailment gates && uv run curtailment findings
uv run python -m curtailment_cl.export      # datos para el visor
```

Con eso funcionan el visor y el servidor MCP. `data/siting.json` sí trae precios reales.

## Reconstruir el dataset

Necesitas [uv](https://docs.astral.sh/uv/), Node con Playwright y una key gratuita del [portal del Coordinador](https://portal.api.coordinador.cl).

```sh
cp .env.example .env            # pega tu key en SIP_USER_KEY; .env está fuera de git
set -a; . ./.env; set +a
uv sync
uv run curtailment all --from 2025-04 --to 2026-11
```

La descarga se guarda en `data/raw/` y se retoma si se corta. Lo más lento es el pronóstico diario, unas 200 consultas por mes: `--no-forecast` lo omite.

Para agregar solo el mes siguiente a un dataset que ya tienes en `data/`:

```sh
uv run curtailment fetch --from 2026-12 --to 2026-12
uv run curtailment extend --to 2026-12
```

Así se hace la publicación mensual: se estima el mes nuevo y los meses ya publicados no cambian.

`uv run pytest` corre las pruebas de validación sobre la muestra, sin red ni key.

## Limitaciones

- **Por central el modelo es bastante menos preciso que para el conjunto.** Mira el error de la central antes de usar su cifra.
- **El satélite ve más sol del que llega bajo las nubes.** El modelo lo corrige con una curva común a todo el país, que quita la mayor parte del error y no todo. El visor muestra el error de cada zona por separado.
- **Las centrales con batería** se publican marcadas y quedan fuera de las pruebas 3 y 4.
- **En verano a mediodía casi no hay horas sin restricción** con que comprobar la estimación.
- **Una brecha con precio cero puede tener otras causas:** decisión de la central, límite local de red, pruebas o una falla corta. Las instrucciones de despacho que publica el Coordinador muestran cuándo había una orden de limitar, no siempre por qué.
- **El registro oficial no es una anotación de órdenes.** Es el pronóstico del día anterior menos la generación, así que hereda el error de ese pronóstico.

**Visor público: <https://vertimiento.cl>.** Muestra las cifras con sus bandas y las cuatro pruebas. El Coordinador está invitado a revisar y corregir. Los datos horarios se descargan en [Releases](https://github.com/Schuchhardt/vertimiento-cl/releases): la [serie principal](https://github.com/Schuchhardt/vertimiento-cl/releases/latest) y, aparte, la [serie histórica](https://github.com/Schuchhardt/vertimiento-cl/releases/tag/history-v1.0).

## Glosario

| Español | Inglés en los datos | Qué es |
|---|---|---|
| Vertimiento, recorte, reducción | *curtailment* | Energía renovable disponible que no se inyecta |
| Energía disponible | `available_mwh` | Estimación de lo que la central podía inyectar con el sol que tuvo |
| Generación real | `injected_mwh` | Lo que inyectó |
| Brecha estimada | `available_mwh` − `injected_mwh` | Energía disponible estimada menos energía inyectada. No es necesariamente un vertimiento |
| Registro de reducciones | `registry_mwh` | La cifra oficial del Coordinador |
| Prueba de validación | *gate* | Criterio que dice cuánto se le puede creer a la estimación |
| Pronóstico del Programa Diario | `forecast_mwh` | Disponibilidad prevista el día anterior |
| Costo marginal (CMg) | `price_usd_mwh` | Precio horario de la energía en la barra de la central |
| Barra | *busbar* | Punto de conexión a la red |
| Prorrata | *pro-rata reduction* | Reparto de una reducción entre centrales |
| SEN | *national grid* | Sistema Eléctrico Nacional |
| PMGD | *small distributed plant* | Pequeño medio de generación distribuida |

## Corregir o contribuir

¿Conoces una central y ves un dato malo? [Corrígelo con este formulario](https://github.com/Schuchhardt/vertimiento-cl/issues/new?template=plant-data.yml); no hace falta programar. Para lo demás, mira [CONTRIBUTING.md](CONTRIBUTING.md).

## Citar

Usa el botón **Cite this repository** de GitHub ([CITATION.cff](CITATION.cff)). Código bajo [MIT](LICENSE); datos bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Fuentes originales: Coordinador Eléctrico Nacional, Open-Meteo, NSRDB (NREL) y NASA POWER, que deben citarse también.

El trabajo previo, central por central, está en [fases 0 y 1](docs/FASES_0_Y_1.md).

---

## English

**Try it without a key:** run the commands under "Probar sin key, con la muestra". They load eight test plants whose sun and prices are real and whose energy and registry are made up.

**How much solar energy could Chile's plants have generated?** An independent hourly estimate of the solar energy available at each plant, compared with what it actually injected into the grid and with the official records of reductions.

The difference between estimated available energy and injected energy is a **gap**. It is not necessarily curtailment: it can also come from faults, from decisions of the plant or from model error. That is why every figure carries its uncertainty band, and why the validation tests are published even when they fail.

<!-- results:en:start -->
**723 plants, 12.2 GW of observed capacity, 2025-04 to 2026-11.** In unrestricted hours the model reproduces fleet generation with a mean error of 2.3 % of capacity.

| Error in unrestricted hours, % of capacity | Hours | RMSE | MAE | Bias |
|---|---|---|---|---|
| Limit | | 11.0 | 7.0 | ±4.0 |
| Fleet | 1,962 | 3.2 | 2.3 | 1.6 |
| Fleet, midday only (hours 11 to 16) | 796 | 3.9 | 3.1 | 2.7 |
| Far north (Arica to Antofagasta): 76 plants | 1,599 | 4.6 | 3.3 | 1.7 |
| Near north (Atacama and Coquimbo): 117 plants | 1,654 | 4.5 | 3.2 | 1.8 |
| Centre (Valparaíso to Maule): 435 plants | 2,768 | 3.2 | 2.4 | 1.5 |
| South (Ñuble to Los Ríos): 95 plants | 2,603 | 3.7 | 2.7 | 1.2 |

A single plant does worse: median MAE of 5.9 %. 503 of 723 meet the three limits on their own.

| Validation test | Result |
|---|---|
| 1. Does the model reproduce generation when there are no restrictions? | **fails** (1 of 20 months outside the limit: 2025-04 (bias 4.93 %)) |
| 2. Does a second method, which uses no irradiance, give similar results? | passes (MAE 4.0 %, bias -1.9 %; test redefined in version 2: it fails the earlier one) |
| 3. Are the results consistent with the official registry? | passes |
| 4. Is the observed difference related to the state of the system? | passes (control plants: -0.14 [-0.38; 0.17] % of capacity; it had to include zero) |

**Since not all four pass, no difference is presented as curtailment.**
<!-- results:en:end -->

**Method in four steps.** (1) We estimate solar irradiance at each plant and hour, from satellite data corrected under cloud. (2) We calculate how much each plant could produce, with a physical model that considers temperature, wind and its design (tracker or fixed, tilt, panel capacity), fitted on unrestricted hours, always from other months. (3) We compare it with what the plant actually injected and with the official registry, with an uncertainty band. (4) We check whether the difference can be trusted, with four validation tests (*gates* in the code and in METHOD.md); if one fails, the difference is called an unexplained gap, not curtailment. Full description in [METHOD.md](METHOD.md).

**Use it.** [Web viewer](web/README.md), [MCP server](mcp/README.md), [catalogue of the grid operator's APIs](docs/API_CATALOGUE.md), and `data/siting.json` for where and when energy costs close to nothing. To rebuild everything, follow the commands above; you need a free API key from the [Coordinador's portal](https://portal.api.coordinador.cl).

**Wind, hills, trees and buildings** were measured at every plant. In zero-price hours without a recorded reduction, wind may explain about 7 GWh and hills 0.2, of a difference that was 377 GWh then; it is 361 now, because a plant with a battery was taken out. No correction met the rules set beforehand, so the estimate did not change: [rules and results](docs/SITE_PROTOCOL.md), [web page](https://vertimiento.cl/en/research).

**Clouds.** The satellite sees too much sun under cloud, and a second satellite product confirms it. The model already corrects for it, at a cost: under a clear sky the estimate reads 1.5 % of capacity high. 98 % of those 361 GWh fall under a clear sky, so the error under cloud does not explain them: [rules and results](docs/SKY_PROTOCOL.md).

**Aerosols and water vapour.** Under a clear sky, a day heavy in either leaves the estimate 0.6 to 0.8 % of capacity higher. Together they may explain about 8 of the 361 GWh. Correcting for them hardly lowers the error and makes the bias at midday worse, so the estimate did not change: [rules and results](docs/AEROSOL_PROTOCOL.md).

**Before April 2025** there is a separate series, January 2024 to March 2025, from another satellite product (NSRDB). It passes the fleet error and the comparison with the registry but fails the control test, so it can only be used for hours with a registry entry. 2022 and 2023 were calculated too and are not published: the estimate gives 33 % and 36 % more than the registry, over the 15 % limit. Rules and results: [docs/HISTORY_PROTOCOL.md](docs/HISTORY_PROTOCOL.md).

**Limitations.** Accuracy per plant is well below fleet accuracy, so read each plant's own error first. The satellite sees more sun than arrives under cloud; one curve for the whole country takes out most of that error, not all, so the viewer shows the error of each zone. Plants with batteries are flagged and left out of tests 3 and 4. In summer there are almost no unrestricted midday hours to check against. A gap at zero price may have causes other than curtailment. The official registry is the day-ahead forecast minus generation, so it inherits that forecast's error.

**Public viewer: <https://vertimiento.cl>.** It shows the figures with their bands and the four tests. This is an independent project, not affiliated with the grid operator, which is invited to review and correct it. The hourly data can be downloaded from [Releases](https://github.com/Schuchhardt/vertimiento-cl/releases): the [main series](https://github.com/Schuchhardt/vertimiento-cl/releases/tag/v1.0) and, separately, the [historical series](https://github.com/Schuchhardt/vertimiento-cl/releases/tag/history-v1.0).

**Correct or contribute.** If you know a plant and see wrong data, [use this form](https://github.com/Schuchhardt/vertimiento-cl/issues/new?template=plant-data.yml); no coding needed. For anything else see [CONTRIBUTING.md](CONTRIBUTING.md#contributing).

**Cite.** See [CITATION.cff](CITATION.cff). Code MIT, data CC BY 4.0. Original sources: Coordinador Eléctrico Nacional, Open-Meteo, NSRDB (NREL), NASA POWER.
