# ¿Influyen las nubes y el clima en la radiación satelital? Informe de la evaluación

30 de diciembre de 2026. Reglas escritas antes de los resultados: [SKY_PROTOCOL.md](SKY_PROTOCOL.md). Código: [tools/sky](../tools/sky/README.md).
Es una medición: **no cambia el modelo, los límites ni ninguna cifra publicada.**

> **Corrección del 30 de diciembre de 2026.** Este informe se hizo con 41 centrales con registro. Una de ellas, PFV Sol del Desierto, comparte conexión con una batería y desde la versión
> v1.2 queda fuera: la brecha publicada pasó de 377 a 361 GWh. Las cifras de abajo son las del estudio original y no se recalcularon, salvo la parte con cielo despejado, que
> sigue siendo el 98 %.

## Resumen

1. **Sí influyen, y el error viene del satélite.** Con nubes densas, un segundo producto satelital (NSRDB) ve entre 25 y 40 % menos sol que el que usamos, sin que intervenga ninguna central. Con cielo despejado difieren en 1 %.
2. **La corrección que ya tiene el modelo quita casi todo ese error.** Con claridad de 0,3 a 0,5 el exceso baja de 6,3 a 0,8 puntos. A cambio, con cielo despejado sube de 0,4 a 1,5.
3. **Las nubes no explican la brecha, aunque sí la mueven.** De los 377 GWh, 369 (98 %) ocurren en horas que el satélite ve despejadas. El error que queda con nubes la cambiaría en unos 6 GWh, hacia arriba. Haber corregido las nubes
   la subió unos 34 GWh, porque también cambia el ajuste de cada central.
4. **El tipo de nube importa, y al revés de lo que habíamos previsto.** Con la misma claridad, el exceso es 1,2 a 1,4 puntos mayor bajo nubes bajas que bajo nubes altas.
5. **En el Norte Grande la curva corrige de más** en las pocas horas muy nubladas: la estimación queda 1,4 a 3,9 puntos bajo lo real. Son 4 % de las horas de la zona.
6. **Los aerosoles y la humedad también cuentan, con cielo despejado:** cerca de 1 punto entre los días más y menos cargados. El modelo no los corrige.

"Claridad" es la radiación del satélite dividida por la de un cielo despejado. "Puntos" son puntos de la capacidad de la central. Los intervalos son de 90 %, remuestreando días.

## 1. ¿El exceso está en el satélite o en las centrales?

La curva de nubes se aprendió mirando la generación. Podía estar corrigiendo algo propio de las centrales, así que se compararon dos productos satelitales en las mismas celdas, sin usar generación: Open-Meteo, el que usa el modelo, y
NSRDB (NREL). 489 celdas, abril a diciembre de 2025, 1,27 millones de horas.

| Claridad | NSRDB dividido por Open-Meteo | Rango según cómo se agrupe | Factor medio de la curva del modelo |
|---|---:|---|---:|
| Menos de 0,3 | 0,60 | 0,58 a 0,77 | 0,61 |
| 0,3 a 0,5 | 0,75 | 0,75 a 0,80 | 0,71 |
| 0,5 a 0,7 | 0,94 | 0,94 a 0,95 | 0,84 |
| 0,7 a 0,85 | 1,03 | 1,00 a 1,03 | 0,94 |
| Más de 0,85 | 1,01 | 1,01 a 1,02 | 1,00 |

La predicción se cumple con las tres formas de agrupar: bajo nubes densas NSRDB ve menos sol, y despejado ve lo mismo. La curva del modelo, aprendida de las centrales, llega a casi el mismo factor.

Con nubes parciales (0,5 a 0,85) NSRDB no pide la rebaja de 6 a 16 % que hace la curva. Ahí la curva puede estar corrigiendo también otra cosa, por ejemplo la separación entre luz directa y difusa.

**Por qué pasa.** La fecha de inicio de los datos (7 de abril de 2025) y la [documentación de Open-Meteo](https://open-meteo.com/en/docs/satellite-radiation-api) apuntan a GOES-19 como fuente en Chile; no se pudo confirmar en cada dato. Ese producto entrega solo
la radiación total, y Open-Meteo calcula la directa y la difusa con una fórmula estadística. La NOAA informa, para el mismo producto en GOES-16, un
[sesgo positivo con radiación baja y media](https://noaasis.noaa.gov/pdf/ps-pvr/goes-16/ABI/Radiation/Full/GOES-16_ABI_L2_SRB_Full_ReadMe.pdf), en general bajo 30 W/m². En Chile,
[Molina, Falvey y Rondanelli (2017)](https://doi.org/10.1038/s41598-017-13761-x) encontraron con otro modelo satelital 1,8 % de exceso con nubes y 0,1 % despejado, y advierten de errores grandes en la costa norte.

**Límite.** Los dos productos usan imágenes de satélites GOES, quizá del mismo, así que un error común a ambos no se ve aquí. NSRDB tampoco es una medición en tierra.

## 2. ¿Cuánto pesa la corrección?

La versión 4 se calculó otra vez para las 723 centrales, con y sin la curva, cada una con su propio ajuste. Con la curva reproduce lo publicado: 0,09 % más de energía, y 380,5 GWh de brecha en lugar de 377,4, por el redondeo de los datos
públicos y porque aquí el ajuste se hace en un paso y no en dos. Por eso las dos columnas se comparan entre sí.

| | Sin la curva | Con la curva |
|---|---:|---:|
| Error medio, horas sin restricción | 7,0 | 6,1 |
| Exceso, claridad menos de 0,3 | 4,2 | 0,4 |
| Exceso, 0,3 a 0,5 | 6,3 | 0,8 |
| Exceso, 0,5 a 0,7 | 5,3 | 1,6 |
| Exceso, 0,7 a 0,85 | 2,8 | 2,1 |
| **Exceso, cielo despejado** | **0,4** | **1,5** |
| Brecha, centrales con registro | 346 GWh | 381 GWh |
| Brecha, centrales de control | −145 GWh | 83 GWh |

**La curva también cambia las horas despejadas.** Cada central se ajusta a su propia generación. Sin la curva, el ajuste baja todo para compensar las nubes. Con ella, la estimación con sol sube 1,4 % y su exceso crece 1,1 puntos, aunque el error medio
de esas horas baja de 6,5 a 6,3. Es un costo de la corrección que no estaba descrito, y pesa porque ahí ocurre casi toda la brecha.

Para separar ambas cosas se hizo una comparación más, **que no estaba prevista**: solo horas despejadas, medidas contra horas despejadas sin restricción. La brecha de las centrales con registro da 364 GWh (330 a 400) sin la curva y 373 (339 a 409) con ella. La conclusión no
depende de la corrección. En las centrales de control da 99 (63 a 128) y 129 (94 a 157), cerca de 2 % de su energía disponible contra 16 % en las que tienen registro: parte de la brecha despejada es error del modelo.

## 3. ¿Qué error queda con la corrección?

Estimado menos real, en puntos de capacidad, horas sin restricción. Primero, centrales que no participaron en la curva; después, las del grupo de desarrollo.

| Claridad | Norte Grande | Norte Chico | Centro | Sur | País | Parte del error total |
|---|---:|---:|---:|---:|---:|---:|
| Menos de 0,3 | −3,9 / −3,5 | 0,5 / −0,2 | 0,4 / 0,5 | 0,0 / 0,0 | 0,3 / 0,4 | 2 % |
| 0,3 a 0,5 | −1,4 / −2,2 | 1,1 / 1,1 | 0,9 / 0,9 | 0,1 / 0,4 | 0,8 / 0,8 | 10 % |
| 0,5 a 0,7 | −0,2 / −0,9 | 2,0 / 0,7 | 1,8 / 1,7 | 1,4 / 1,4 | 1,7 / 1,5 | 16 % |
| 0,7 a 0,85 | 2,6 / 0,9 | 2,5 / 1,0 | 2,4 / 2,2 | 2,8 / 2,4 | 2,5 / 2,0 | 14 % |
| Más de 0,85 | 2,4 / 2,3 | 1,7 / 2,4 | 1,4 / 1,5 | 1,9 / 1,1 | 1,6 / 1,6 | 58 % |

Con cielo despejado también sobran 1,6 puntos, así que ese exceso no es de las nubes. Lo propio de las nubes es la diferencia con esa fila: menos de 1 punto en el país. Se ve sobre todo con nubosidad parcial (0,7 a 0,85),
donde una hora mezcla sol y sombra.

En el Norte Grande, con claridad bajo 0,5, la estimación queda corta en los dos grupos de centrales. Una curva común a todo el país no le calza a esa zona.

## 4. ¿Importa el tipo de nube?

Se compararon horas nubladas de la misma zona, claridad y altura del sol según la capa en que ERA5 pone las nubes. Nubes altas menos nubes bajas, en puntos:

| Zona | Centrales fuera de la curva | Centrales de desarrollo |
|---|---|---|
| País | −1,2 (−1,7 a −0,8) | −1,4 (−1,8 a −0,9) |
| Norte Grande | −1,8 (−3,4 a −0,2) | −2,0 (−3,6 a −0,5) |
| Norte Chico | −2,0 (−3,7 a −0,5) | −1,6 (−2,5 a −0,7) |
| Centro | −1,2 (−1,8 a −0,7) | −1,5 (−2,1 a −1,0) |
| Sur | −1,5 (−2,2 a −0,9) | −1,0 (−1,6 a −0,3) |

**La predicción falló:** esperábamos más exceso con nubes altas y delgadas, que el satélite distingue mal. Es al revés en las cuatro zonas y en los dos grupos. La nube baja, como la que entra desde la costa, es la que más sol de sobra deja en la
estimación. ERA5 tiene celdas de unos 25 km y ubica mal la nube costera, así que el efecto real puede ser mayor.

## 5. ¿Hay nubes que el satélite no ve?

En horas que el satélite llama despejadas y ERA5 cubiertas, el exceso sube 0,3 (−0,1 a 0,8) y 0,2 puntos (−0,2 a 0,7). **No se confirma** para el país.

## 6. Aerosoles, humedad y temperatura, con cielo despejado

Tercio más alto contra tercio más bajo, comparando la misma central, mes y hora del día:

| Variable | Centrales fuera de la curva | Centrales de desarrollo |
|---|---|---|
| Aerosoles (CAMS) | +1,0 (0,7 a 1,2) | +0,7 (0,5 a 1,0) |
| Humedad de la atmósfera (ERA5) | +0,8 (0,5 a 1,1) | +1,0 (0,7 a 1,2) |
| Temperatura (ERA5) | −0,4 (−0,7 a −0,1) | −0,3 (−0,6 a 0,0) |

La predicción sobre aerosoles se cumple en el país, el Centro y el Sur; en los dos nortes no se repite en ambos grupos. Aerosoles y humedad suelen subir juntos y aquí no se separaron. Parte del efecto puede ser polvo sobre los paneles.

## 7. ¿Qué significa para la brecha de 377 GWh?

Horas de precio cero sin reducción registrada, 41 centrales comparables con registro:

| Claridad | Brecha, GWh | Horas |
|---|---:|---:|
| Menos de 0,3 | −0,3 | 292 |
| 0,3 a 0,5 | −0,9 | 1.309 |
| 0,5 a 0,7 | −3,0 | 2.224 |
| 0,7 a 0,85 | 12,2 | 3.810 |
| **Más de 0,85** | **369,4** | 39.400 |

- **299 GWh ocurren cuando el satélite y ERA5 coinciden en que casi no hay nubes** (cobertura bajo 20 %). En 16 GWh el satélite ve despejado y ERA5 cubierto.
- De abril a diciembre de 2025, 173 de los 178 GWh ocurren cuando los dos productos ven despejado. Este cálculo se agregó después de ver los resultados.
- En las horas despejadas la brecha es 15,5 % de la energía disponible, o 11,9 puntos de capacidad. El exceso del modelo con ese cielo es de 1 a 2,5 puntos.
- El error que queda por claridad explicaría **−6,1 GWh (−10,5 a −2,8)**. El signo negativo indica que, al descontarlo, la brecha crece. Con todas las centrales como referencia da −4,1 (−6,8 a −2,0).
- El exceso propio de las horas nubladas, comparado con las despejadas, suma a lo más 4,8 GWh (−0,1 a 8,9).
- En las centrales de control, que muestran 82 GWh, el mismo cálculo da −18,3 (−26,7 a −10,5): las nubes tampoco explican ese resto.

**Esto no convierte la brecha en vertimiento.** Descarta una causa. Siguen abiertas las fallas, las decisiones de la central, los límites locales y otros errores del modelo, y la prueba 1 sigue sin pasar.

## Limitaciones

- No hay mediciones en tierra en esta evaluación. Es lo que más ayudaría: una comparación con estaciones de radiación (por ejemplo, de la Dirección Meteorológica o Agromet) en la costa norte y el Centro.
- Todos los meses y centrales ya se habían visto en total. Los dos grupos dan una repetición, no una prueba limpia.
- ERA5 y CAMS son modelos, no observaciones de cada central.

## Qué conviene hacer

Nada antes de la prueba de diciembre de 2026: la versión 4 sigue congelada. Después, con su propio protocolo:

1. **Curva de nubes con tipo de nube** (baja o alta) y otra forma para el Norte Grande. Puede mejorar horas nubladas; no moverá la brecha en forma apreciable.
2. **Aerosoles y humedad con cielo despejado.** Tiene más posibilidades de importar, porque ahí está el 58 % del error y el 98 % de la brecha. Conviene mirar junto con esto el exceso de 1,5 puntos que deja el ajuste.
   Se midió el 31 de diciembre: [INVESTIGACION_AEROSOLES.md](INVESTIGACION_AEROSOLES.md).
3. **Contrastar con estaciones en tierra** antes de adoptar cualquiera de las dos.
