# curtailment-cl

Estimación independiente, basada en física, de la energía solar disponible por central y por hora en el norte de Chile, para contrastarla con el registro oficial de reducciones del Coordinador Eléctrico Nacional (CEN).

*An independent, physics-based estimate of hourly available solar energy per plant in northern Chile, to be compared with the grid operator's official curtailment registry. Status: Phase 1 (one plant). No curtailment finding is claimed yet.*

**Estado: fase 1, una central.** Hay un modelo físico para Campos del Sol. Todavía no se afirma ningún hallazgo de vertimiento.

## Fase 1: Campos del Sol, marzo de 2026

[Notebook con todo el cálculo](phase1/campos_del_sol.ipynb). Los parámetros se fijaron antes de mirar el error y ninguno se ajustó a la generación de la planta.

**Compuerta 1, cadena física.** Horas de sol sin registro y con costo marginal sobre 10 USD/MWh. Error como porcentaje de la potencia neta (363,8 MW).

| Mes | Horas | RMSE (≤ 11) | MAE (≤ 7) | Sesgo (≤ 4) | |
|---|---|---|---|---|---|
| Enero | 5 | 4,7 | 4,2 | −0,9 | muestra insuficiente |
| Febrero | 10 | 11,9 | 9,2 | 0,3 | muestra insuficiente |
| Marzo | 20 | 7,3 | 5,4 | −2,1 | una sola hora de mediodía |
| Abril | 45 | 5,9 | 4,7 | 0,5 | pasa |
| Mayo | 127 | 6,2 | 3,9 | 0,0 | pasa |
| Junio | 188 | 10,3 | 6,5 | 2,1 | pasa, justo |
| Julio | 155 | 9,9 | 6,8 | 2,9 | pasa, justo |

Los umbrales son los de la [Norma Técnica, art. 2-93](https://www.cne.cl/wp-content/uploads/2025/04/2025.03-PROGRAMACION-DE-LA-OPERACION.pdf).

**Compuerta 2: no pasa.** Los dos estimadores solo convergen dentro de la banda en abril. En marzo el MAE es 7,1 % contra un límite de 7 %.

**Marzo contra el registro**, en las 297 horas con registro positivo:

| Energía disponible | GWh |
|---|---|
| Oficial (generación + registro) | 85,1 |
| A, cadena física | 86,1 (81,1–84,9 al corregir por el error de mayo–julio) |
| B, envolvente empírica | 85,5 |

El total calza, pero la forma horaria no. A la hora 10 el disponible oficial promedia 337 MW y la planta nunca superó 296 MW a esa hora en marzo. A la hora 16 promedia 277 MW y la planta alcanzó 327 MW. Es coherente con un pronóstico alto en la mañana y bajo en la tarde, pero **no está demostrado**: la cadena física también queda entre 3 % y 5 % sobre los mejores mediodías observados en verano.

**Límites:** una sola central; marzo no tiene horas limpias con que validarse; la potencia DC (382 MWp) viene del proveedor de seguidores, y mover los parámetros no públicos lleva el recorte estimado de marzo de 26,6 a 33,1 GWh, contra 29,4 GWh del registro.

## Nota de viabilidad (27-12-2026)

| Pregunta | Respuesta |
|---|---|
| ¿Hay generación horaria por central? | **Sí, sin API key.** El portal "Generación Real" entrega un CSV mensual. La API SIP sigue sin probar: responde 403 sin credencial. |
| ¿Hay irradiancia horaria libre para Atacama en 2026? | **Sí.** Open-Meteo satelital: 744 horas en marzo de 2026, 2 nulas. En el punto probado (27°S, 70°O) solo hay datos desde abril de 2025. |
| ¿En qué formato baja el registro de reducciones? | **XLSX mensual**, matriz central × hora por día, publicado hasta noviembre de 2026. |

**Veredicto: viable, pero la hipótesis central debe reformularse** antes de la fase 1.

### Hallazgo: el registro no es una anotación, es el residuo de un pronóstico

El plan suponía que la energía disponible oficial es la generación más el vertimiento que registró el operador. El [procedimiento del CEN de septiembre de 2026](https://www.coordinador.cl/wp-content/uploads/2026/11/Procedimiento_Recortes_ERV.pdf) dice otra cosa. Mientras hay una prorrata activa:

    recorte = max(0, pronóstico del Programa Diario − generación medida)

Fuera de una prorrata, el recorte es cero por definición. Lo comprobamos con los cuatro días de febrero de 2026 cuyo Programa Diario encontramos (1, 2, 11 y 20), en 70 centrales:

| Horas con registro > 1 MWh | Valor |
|---|---|
| Horas-central | 2.022 |
| Registro oficial | 64.954 MWh |
| `max(0, pronóstico − generación)` recalculado | 65.052 MWh |
| Correlación | 0,975 |
| Horas dentro de 5 % o 1 MWh | 75 % |

El cálculo es horario y el del CEN es por minuto, así que no se espera igualdad hora a hora.

Con `Ê` la energía disponible estimada, `F` el pronóstico y `G` la generación, Δ se separa en dos magnitudes distintas:

- **Con prorrata:** si ambos términos son positivos, `Δ = (Ê − G) − (F − G) = Ê − F`. La generación se cancela. Lo que se audita es el **error del pronóstico**, y puede salir en cualquier dirección: el registro también puede sobrestimar.
- **Sin prorrata:** `Δ = max(0, Ê − G)`. Aquí está la pregunta original: reducciones sin instrucción, clipping, suciedad y fallas.

Deben reportarse por separado. Sumarlas mezcla dos fenómenos.

### Otras correcciones al plan

1. **Las cifras "que no calzan" son en buena parte diferencias de alcance.** En los archivos del CEN, 2025 suma 6.205 GWh con hidro y 6.044 GWh solo con solar y eólica. Enero–julio de 2026 suma 2.677 GWh solar más eólica, y 2.720 GWh con hidro. Los 6.084 GWh atribuidos a ACERA para 2025 siguen sin explicación.
2. **La compuerta 3 valida menos de lo previsto.** El agregado oficial depende del pronóstico, así que calzar con él detecta errores de unidades y de huso, no exactitud.
3. **Las horas sin restricción son escasas.** En marzo de 2026, entre las horas 11 y 18, solo el 41 % de las horas-central tiene registro cero. En Campos del Sol son 50 de 248. Eso limita la compuerta 1 y sesga la envolvente empírica. Registro cero tampoco prueba que no hubiera prorrata.
4. **Hay baterías.** La generación trae filas BESS de inyección y retiro. Una planta que carga su batería puede parecer recortada sin estarlo. El almacenamiento detrás del medidor podría no verse.
5. **Seguimiento y razón DC/AC no son campos estructurados** en las tres fichas de Infotécnica revisadas. Hay coordenadas y potencia. Habrá que inferirlos o sacarlos de los anexos.
6. **El registro solar cubre 72 unidades**, contra 763 series solares en el archivo de generación.

### Trampas de datos

- Las horas del CEN son locales y marcan el **fin** del intervalo. En febrero y marzo, hora local + 3 = UTC (la correlación con el satélite es máxima con ese desfase en tres centrales). Falta tratar el cambio de hora.
- NASA POWER marca el **inicio** de la hora. Sin corregirlo, el RMSE contra Open-Meteo sube de 47 a 210 W/m².
- El costo marginal numera las horas de 0 a 23; la generación, de 1 a 24.
- Los nombres de central difieren entre registro y generación. `phase0/check_registry.py` trae la homologación.

### Fuentes

| Dato | Fuente | Probado |
|---|---|---|
| Generación horaria | [Generación Real](https://www.coordinador.cl/operacion/graficos/operacion-real/generacion-real/) | Febrero y marzo de 2026 |
| Registro de reducciones | [Reducciones ERV 2026](https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/reducciones-erv-2026/) | 2025 y 2026 |
| Pronóstico ERV | Programa Diario, hoja `ERV` | Solo 4 días encontrados |
| Costo marginal | [CMg preliminar y real](https://www.coordinador.cl/mercados/graficos/descarga-datos-costos-marginales/costo-marginal-preliminar-real/) | Todo 2026, horario, 8 barras de referencia. Falta el detalle por barra de cada central |
| Coordenadas y potencia | `api-infotecnica.coordinador.cl/v1/centrales/` | 3 centrales |
| Irradiancia | [Open-Meteo Satellite](https://open-meteo.com/en/docs/satellite-radiation-api) | 2025–2026, un punto |
| Irradiancia y meteorología, respaldo | [NASA POWER](https://power.larc.nasa.gov/) | Febrero y marzo de 2026 |
| Irradiancia, serie larga | [NSRDB GOES](https://developer.nlr.gov/docs/solar/nsrdb/) | No probado; requiere key |

### Pendiente

- [ ] Descargar el pronóstico ERV histórico por la API del SIP (fuente ya validada, ver abajo). Hoy, donde el registro es positivo, se reconstruye como generación + registro.
- [ ] Conseguir los períodos de prorrata por central (Movimiento de Centrales).
- [x] API key del SIP: se obtiene en <https://portal.api.coordinador.cl> ([manual](https://www.coordinador.cl/wp-content/uploads/2024/03/Manual_Uso_Portal_Desarrollador-v1.1.pdf)) y va en `.env` (ver `.env.example`).

### Pronóstico histórico por la API

`GET https://sipub.api.coordinador.cl/generacion-programada-pcp/v4/findByDate` entrega `capacidad_disponible_mw`, que es el mismo pronóstico de la hoja `ERV` del Programa Diario: 358 de 358 pares central-hora coinciden dentro de 1 % (1 de febrero de 2026, horas 13 y 14, solares y eólicas). También responde para marzo de 2026.

- `fecha_hora` marca el inicio de la hora: `12:00` es la hora 13 del Programa Diario.
- Los filtros por central que probamos (`idCentral`, `id_central`, `llave_gen`, `llaveGen`) se ignoran sin error. En `generacion-real/v3` `idCentral` sí funciona.
- La respuesta viene ordenada por hora, con unas 1.750 filas por hora y varios días de horizonte. Con `limit=5000`, las horas de sol del primer día están en las páginas 3 a 8; con `limit=20000` respondió 502.
- A 60 consultas por hora, un mes toma unas 3 horas.
- [ ] Completar la revisión de literatura. Una búsqueda rápida no encontró un trabajo equivalente, pero no es concluyente.

## Reproducir las comprobaciones

`phase0/` es código desechable. Requiere `curl`, `unzip`, [uv](https://docs.astral.sh/uv/) y Node con Playwright.

    phase0/fetch.sh
    uv run phase0/check_registry.py
    phase1/fetch.sh
    cd phase1 && uv run jupyter nbconvert --to notebook --execute --inplace campos_del_sol.ipynb

El portal del CEN preselecciona el año más reciente. Cuando deje de ser 2026, `phase1/fetch.sh` se detiene con un error y habrá que agregar la selección de año.

Los datos originales pertenecen al Coordinador Eléctrico Nacional y no se redistribuyen aquí.
