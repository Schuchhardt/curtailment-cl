# curtailment-cl

Estimación independiente, basada en física, de la energía solar disponible por central y por hora en el norte de Chile, para contrastarla con el registro oficial de reducciones del Coordinador Eléctrico Nacional (CEN).

*An independent, physics-based estimate of hourly available solar energy per plant in northern Chile, to be compared with the grid operator's official curtailment registry. Status: Phase 0 (feasibility). No results yet.*

**Estado: fase 0, viabilidad.** Todavía no hay modelo ni estimación propia de vertimiento.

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

### Pendiente antes de la fase 1

- [ ] Conseguir el pronóstico ERV histórico completo. Sin él no se puede auditar la parte con prorrata.
- [ ] Conseguir los períodos de prorrata por central (Movimiento de Centrales).
- [ ] Solicitar la API key del SIP.
- [ ] Completar la revisión de literatura. Una búsqueda rápida no encontró un trabajo equivalente, pero no es concluyente.

## Reproducir las comprobaciones

`phase0/` es código desechable. Requiere `curl`, `unzip`, [uv](https://docs.astral.sh/uv/) y Node con Playwright.

    phase0/fetch.sh
    uv run phase0/check_registry.py

Los datos originales pertenecen al Coordinador Eléctrico Nacional y no se redistribuyen aquí.
