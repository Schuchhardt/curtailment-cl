# ¿Influyen los aerosoles y la humedad con cielo despejado? Informe de la evaluación

31 de diciembre de 2026. Reglas escritas antes de los resultados: [AEROSOL_PROTOCOL.md](AEROSOL_PROTOCOL.md). Código: [tools/aerosol](../tools/aerosol/README.md).
Es una medición: **no cambia el modelo, los límites ni ninguna cifra publicada.** Tampoco usa datos de diciembre de 2026, el mes reservado para la prueba de la versión 4.

## Resumen

1. **Cada uno tiene su propio efecto.** Con la humedad y la temperatura descontadas, un aire más cargado de aerosoles deja la estimación 0,6 a 0,7 puntos más alta. Con los aerosoles descontados, uno más húmedo la deja 0,7 a 0,8 más alta.
2. **Explican poco de la brecha:** unos 8 GWh (5,9 a 9,8) de los 361, cerca de 2 %. Casi todo es humedad.
3. **Corregirlos no vale la pena por ahora.** El error medio por central bajaría de 7,09 a 7,06 puntos, menos de la mitad de lo que pedía la regla, y el sesgo de mediodía empeoraría.
4. **El origen más probable es la luz directa.** Frente a un segundo producto satelital, el nuestro reacciona poco a los aerosoles y a la humedad en la luz directa, pero no en la radiación total.
5. **Una parte dura varios días.** El aire cargado de la semana anterior también se asocia a más exceso. Puede ser polvo sobre los paneles; la lluvia no lo confirma.

"Puntos" son puntos de la capacidad de la central. Los intervalos son de 90 %, remuestreando días. Los aerosoles se miden por su espesor óptico (cuánta luz quitan) y la humedad, por los milímetros de agua en la columna de aire.
Donde hay dos cifras, la primera es de las centrales que no participaron en la curva de nubes y la segunda, de las de desarrollo.

## 1. ¿Tiene cada uno su propio efecto?

El [estudio de nubes](INVESTIGACION_NUBES.md) encontró cerca de 1 punto para cada uno, sin separarlos. Aquí se comparan horas despejadas y sin restricción de la misma central, mes y hora del día, con las tres variables a la vez: 524.000 horas.

| Exceso de la estimación, en puntos | Por separado | Con las otras descontadas |
|---|---|---|
| Por cada 0,1 de espesor óptico de aerosoles | 0,91 / 0,77 | **0,73** (0,49 a 1,01) / **0,58** (0,31 a 0,82) |
| Por cada 10 mm de agua | 1,07 / 1,23 | **0,85** (0,52 a 1,19) / **1,05** (0,69 a 1,40) |
| Por cada grado de temperatura | | −0,10 (−0,17 a −0,04) / −0,07 (−0,12 a −0,01) |

La predicción se cumple: los dos efectos son positivos en ambos grupos. Entre un día de poca carga y uno de mucha (percentiles 10 y 90 de un mismo mes y hora) hay 0,10 de espesor óptico y 8 mm de agua, que es de donde salen las cifras del resumen.

| Zona | Aerosoles | Humedad |
|---|---|---|
| Norte Grande | 1,84 / 1,29, se repite | 1,58 / 0,81, no se repite |
| Norte Chico | 0,64 / −0,68, no se repite | 0,79 / 0,90, se repite |
| Centro | 0,73 / 0,29, se repite | 0,96 / 1,25, se repite |
| Sur | 0,69 / 1,40, se repite | 0,14 / 0,76, no se repite |

"Se repite" quiere decir que el intervalo excluye el cero en los dos grupos y con el mismo signo.

## 2. ¿La humedad es una señal de nubes delgadas?

En parte. En las horas en que ERA5 ve menos de 20 % de nubes, el efecto de la humedad baja a 0,51 (0,16 a 0,87) y 0,75 (0,34 a 1,19), cerca de un tercio menos. Sigue en los dos grupos, así que no todo es nube. El de los aerosoles queda en 0,71 (0,44 a 0,98) y 0,32 (0,02 a 0,62).

Por zona, con ese filtro solo se repiten la humedad en el Centro y los aerosoles en el Sur. **En los dos nortes, donde está la mayor parte de la brecha, ninguno se repite:** ahí la evidencia es débil.

## 3. ¿Está en la radiación del satélite?

Se compararon Open-Meteo, el producto que usa el modelo, y NSRDB en las mismas 487 celdas, de abril a diciembre de 2025, sin usar ninguna central. Cuánto cambia cada producto:

| | Por cada 0,1 de aerosoles | Por cada 10 mm de agua |
|---|---:|---:|
| Radiación total, Open-Meteo | −1,2 % | −6,2 % |
| Radiación total, NSRDB | −0,8 % | −6,3 % |
| Diferencia | −0,38 (−0,56 a −0,24) | 0,07 (−0,11 a 0,27) |
| Luz directa, Open-Meteo | −2,4 % | −8,9 % |
| Luz directa, NSRDB | −4,0 % | −11,4 % |
| **Diferencia** | **1,56 (1,09 a 2,08)** | **2,51 (1,87 a 3,15)** |

**La predicción se cumple a medias.** Esperábamos que a Open-Meteo le sobrara sol con más aerosoles, tanto en la radiación total como en la directa. Ocurre en la directa; en la total es al revés. Calza con que
[Open-Meteo calcula la luz directa con una fórmula](https://open-meteo.com/en/docs/satellite-radiation-api) que solo parte de la radiación total. El tamaño también es parecido al del exceso en las centrales, que es de 1,1 % de la estimación por cada 0,1 de aerosoles y 2,0 % por cada 10 mm.
Es una explicación razonable, no una demostración: parte de esa luz directa se compensa con la difusa, y no lo calculamos.

El efecto es mayor en centrales con seguidor, que dependen más de la luz directa, que en las fijas: 0,77 / 0,63 contra 0,44 / 0,26 con aerosoles. Va en la dirección prevista, pero los intervalos se traslapan.

**No previsto.** Con cielo despejado, la luz directa de Open-Meteo suma 16 % menos que la de NSRDB, aunque la radiación total difiere en 1 %. La distancia crece con el sol bajo: 30 % bajo los 20° de altura y 12 % sobre los 40°. El ajuste de cada central absorbe el nivel,
pero no la forma del día. Es una pista mayor que los aerosoles, y para saber cuál de los dos productos acierta hacen falta mediciones en tierra.

## 4. ¿Es la luz, o polvo en los paneles?

Al agregar los aerosoles y la lluvia de los siete días anteriores:

| | Resultado |
|---|---|
| Aerosoles de la hora | 0,79 (0,54 a 1,09) / 0,64 (0,38 a 0,89): se mantiene, así que hay un efecto en la luz |
| Aerosoles de la semana anterior | 0,99 (0,58 a 1,36) / 0,79 (0,43 a 1,17): también cuenta |
| Lluvia de la semana anterior, por 10 mm | 0,00 (−0,08 a 0,07) / 0,02 (−0,06 a 0,09): sin efecto |

Lo de la semana anterior puede ser polvo depositado. Si lo fuera, la lluvia debería limpiar y bajar el exceso, y eso no se ve. La lluvia de ERA5 es imprecisa y dentro de un mismo mes varía poco en el norte, así que la duda queda abierta.

## 5. ¿Qué significa para la brecha?

Horas de precio cero sin reducción registrada y con cielo despejado: 352 de los 361 GWh. Se aplicó cada efecto a la diferencia entre el aire de esas horas y el que cada central tuvo en sus horas de referencia.

| | Centrales con registro (40) | Centrales de control (642) |
|---|---|---|
| Brecha | 361 GWh | 82 GWh |
| Explicado por aerosoles | 1,7 (1,1 a 2,3) | −2,6 (−3,6 a −1,8) |
| Explicado por humedad | 6,2 (4,1 a 8,1) | 12,1 (8,0 a 15,7) |
| **Los dos** | **7,9 (5,9 a 9,8)** | **9,5 (5,2 a 13,3)** |

Las horas de precio cero son más húmedas porque se concentran en verano. La cifra tiende a exagerar: el ajuste de cada central pesa más los meses cercanos y ya absorbe parte de esa diferencia entre estaciones.

**Esto no convierte la brecha en vertimiento.** Descarta que estas dos causas la expliquen. Siguen abiertas las fallas, las decisiones de la central, los límites locales y otros errores del modelo, y la prueba 1 sigue sin pasar.

## 6. ¿Convendría corregirlo?

Se aprendió la corrección en una mitad de 180 centrales de desarrollo y se aplicó en la otra. Error en puntos, horas sin restricción:

| | Versión 4 | Ambos | Solo aerosoles | Solo humedad |
|---|---:|---:|---:|---:|
| Error medio, central promedio | 7,094 | 7,056 | 7,081 | 7,066 |
| Error medio, flota | 3,602 | 3,560 | 3,592 | 3,567 |
| Sesgo, flota | 2,203 | 2,165 | 2,194 | 2,174 |
| Sesgo, central promedio | 1,700 | 1,700 | 1,700 | 1,700 |
| Sesgo a mediodía, flota | 3,462 | 3,493 | 3,469 | 3,487 |
| Sesgo a mediodía, central promedio | 1,873 | 1,918 | 1,881 | 1,910 |

**No cumple la regla.** Pedía bajar al menos 0,10 puntos el error de la central promedio sin empeorar ningún sesgo en más de 0,01. Baja 0,04, y el sesgo a mediodía sube 0,03 en la flota y 0,05 en la central promedio.

## Limitaciones

- No hay mediciones en tierra. CAMS y ERA5 son modelos, con celdas de 40 y 25 km: suavizan el polvo local y la humedad de los valles. Eso tiende a mostrar efectos menores que los reales.
- NSRDB es otro modelo y también usa datos de aerosoles y humedad de un modelo global. No es una medición.
- Todos los meses y centrales ya se habían visto. Los dos grupos dan una repetición, no una prueba limpia.
- El efecto se mide dentro de cada mes. Llevarlo a diferencias entre invierno y verano, como en la sección 5, es una extrapolación.
- La primera regla para dividir las centrales en mitades (sección 6) no dividía nada. Se reparó antes de ver ningún puntaje, y quedó anotado en el protocolo.
- Esto no explica el exceso medio de 1,5 puntos con cielo despejado, porque el ajuste de cada central absorbe los promedios.

## Qué conviene hacer

1. **Nada antes de la prueba de diciembre de 2026.** La versión 4 sigue congelada.
2. **Dejar de lado una corrección propia para aerosoles y humedad**, salvo que aparezcan datos mejores.
3. **Mirar primero la separación entre luz directa y difusa.** Es la pista más grande de este estudio y podría abarcar también a los aerosoles y a la humedad. Requiere estaciones en tierra y un protocolo propio, después de la prueba. Al diseñar la curva de nubes, volver a separarlas no trajo
   una mejora real ([CLOUD_PROTOCOL.md](CLOUD_PROTOCOL.md)), así que no hay garantía de que sirva.
