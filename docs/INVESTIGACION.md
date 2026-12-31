# Viento, cerros, árboles y construcciones: informe de la investigación

29 de diciembre de 2026. Versión para leer en pantalla: <https://vertimiento.cl/investigacion>.
Reglas escritas antes de los resultados: [SITE_PROTOCOL.md](SITE_PROTOCOL.md). Código: [tools/site](../tools/site/README.md).

> **Corrección del 30 de diciembre de 2026.** Este informe se hizo con 41 centrales con registro. Una de ellas, PFV Sol del Desierto, comparte conexión con una batería y desde la versión
> v1.2 queda fuera: la brecha publicada pasó de 377 a 361 GWh. Las cifras de abajo son las del estudio original y no se recalcularon.

## Resumen

El proyecto estima cuánta energía solar tenía disponible cada central y la compara con su generación real y con el registro oficial de reducciones. En horas de precio cero sin reducción registrada queda una diferencia de **377 GWh** (banda: 323 a 439), que no demuestra por sí sola que haya habido un vertimiento.
Este trabajo revisó si esa brecha, o el error del modelo, viene de cosas que el modelo no considera: viento, cerros, árboles y construcciones.

1. **Los tres efectos existen, pero no explican la brecha.** El viento explicaría unos 6,7 GWh (3,2 a 9,9) y los cerros 0,2.
2. **Los cerros se ven con claridad en los datos.** Con el sol bajo y completamente tapado, la estimación queda 6,0 puntos de capacidad sobre lo real en la mañana y 3,2 en la tarde. Son pocas horas y de poca energía.
3. **Árboles y construcciones pesan poco.** A la mitad de las centrales les quitan menos de 0,1 % de la energía de un año despejado. En 98 de 723 pasan de 1 %, con un máximo de 6,6 %.
4. **El viento importa en el norte.** Las centrales con seguidor del Norte Grande pierden 1,7 % de su capacidad (0,1 a 3,0) con ráfagas sobre 36 km/h.
5. **Ninguna corrección cumplió las reglas, así que la estimación publicada no cambió.** La mejor baja el error de una central promedio de 6,16 a 6,14 %.
6. **El error que queda está en otra parte.** El 68 % ocurre con el sol a más de 20° de altura, donde el entorno no tapa nada.

## 1. Qué se midió y con qué datos

| Qué | Fuente | Detalle |
|---|---|---|
| Cerros | Copernicus DEM GLO-30 (ESA) | Horizonte de cada central cada 5°, hasta 40 km, con curvatura de la Tierra |
| Árboles | Altura de copas a 1 m, versión 2 (Meta y WRI) | Hasta 200 m alrededor del contorno de la central |
| Construcciones | Overture Maps | Hasta 200 m. Si no traen altura se suponen 4 m |
| Contorno de las centrales | OpenStreetMap, vía Overture (ODbL) | 541 de 723 centrales. En las otras 182 se usó un cuadrado del tamaño esperado |
| Viento | NASA POWER y ráfagas de ERA5, vía Open-Meteo | Celdas de unos 50 y 25 km |

Ninguna fuente depende del precio, de las órdenes de despacho ni del registro.

**Cómo se evitó engañarse.** El país se divide en cuadros de medio grado. La mitad se usa para desarrollar y la otra se reserva. El error se mide solo en horas sin restricción, donde la
central debió entregar todo lo que podía. Los porcentajes de error y de pérdida son puntos de capacidad de la central. Los intervalos son de 90 %, remuestreando días.

## 2. Cerros

393 de las 723 centrales tienen un horizonte de más de 5° hacia el este o el oeste. Diferencia entre lo estimado y lo real, con el sol entre 5° y 10° de altura:

| Parte de la hora con el sol tapado | Mañana | Tarde |
|---|---:|---:|
| Nada | +0,5 | +0,4 |
| 1 a 20 % | +1,0 | +0,4 |
| 20 a 50 % | +2,3 | +0,7 |
| 50 a 99 % | +4,4 | +2,6 |
| Todo | +6,0 | +3,2 |

La diferencia crece con la parte tapada, como se espera si la causa es el cerro. Las filas de "todo" tienen 18 y 17 centrales.

En un año despejado los cerros quitan 0,06 % de la energía a la central mediana. En 71 centrales quitan más de 1 % y el máximo es 4,3 % (PMGD PFV Casuto).

## 3. Árboles y construcciones

El efecto es débil. En la mañana, las centrales con sombra calculada quedan entre 0,6 y 1,5 puntos sobre lo real, y las sin sombra 0,7 bajo lo real, pero la diferencia no crece con la sombra. En la tarde
va de 0,1 a 1,0 y es menor que el error normal del modelo.

Hay tres límites: las imágenes de árboles son de fechas distintas, muchas construcciones no traen altura y una de cada cuatro centrales no tiene su contorno en el mapa. No se puede descartar un
efecto importante en una central puntual; sí que sea una causa general.

Cada central muestra ahora en el sitio su horizonte, el recorrido del sol en junio y diciembre, y cuánto le quitan sus cerros, árboles y construcciones.

## 4. Viento

Los seguidores se ponen horizontales con viento fuerte para protegerse y captan menos sol. Se comparó cada hora ventosa con horas de la misma central, el mismo mes y la misma hora del día con ráfagas bajo 29 km/h.

**Primer resultado: nada a nivel de país.** Con ráfagas sobre 45 km/h los seguidores pierden 0,1 % (−0,5 a 0,8).

**Segundo: algo en el norte, que no estaba previsto.** Al separar por zona, 17 centrales con seguidor del Norte Grande perdían 7,7 % (3,9 a 12,3) sobre 45 km/h. Una división hecha después de mirar no prueba nada, así
que se escribió la hipótesis y se midió en 39 centrales de esa zona que no se habían mirado:

| Ráfaga, Norte Grande con seguidor | Pérdida | Intervalo | Días |
|---|---:|---|---:|
| 36 a 45 km/h | 0,3 | −1,5 a 1,6 | 58 |
| Más de 45 km/h | 5,2 | 3,0 a 8,6 | 24 |
| **Más de 36 km/h (la prueba fijada)** | **1,7** | **0,1 a 3,0** | 64 |

Se confirmó, por poco. En el Norte Chico los seguidores pierden 1,8 (0,5 a 3,0) y las centrales fijas no. En el Centro y el Sur no hay pérdida.

**Lo que no se puede afirmar.** Se había anotado que, si la causa era el seguidor, las centrales fijas no debían perder. En el Norte Grande las cuatro centrales fijas también pierden: 7,6 (2,1 a 12,3). Son muy pocas,
pero impiden asegurar que sea el seguidor. Puede haber también polvo en el aire u otra causa que llegue con el viento. Además, ERA5 no ve el viento de cada valle, así que el efecto real puede ser mayor.

## 5. Las correcciones que se probaron

Regla fijada antes: el error debe bajar en la flota y en la central promedio, al menos 0,05 puntos en una de las dos, sin que empeore el sesgo general ni el de mediodía. Con 176 centrales y 222.681 horas de desarrollo:

| Corrección | Error, central | Error, flota | Sesgo a mediodía, central | Sesgo a mediodía, flota | Resultado |
|---|---:|---:|---:|---:|---|
| Versión 4, publicada | 6,161 | 3,242 | 1,923 | 2,424 | |
| Cerros, con nuevo ajuste | 6,108 | 3,231 | 1,955 | 2,446 | No pasa: empeora el mediodía |
| Árboles y construcciones | 6,158 | 3,245 | 1,928 | 2,424 | No pasa: no mejora la flota |
| Ambos | 6,105 | 3,232 | 1,959 | 2,447 | No pasa: empeora el mediodía |
| Cerros, sin nuevo ajuste | 6,137 | 3,221 | 1,923 | 2,424 | No pasa: mejora menos de 0,05 |

La última se diseñó después de ver fallar a las otras, y se dejó escrito antes de correrla. En las horas que toca (4,7 %) funciona: el error baja de 4,3 a 3,8 y el sesgo de 2,3 a −0,2. Pero en el total mejora la mitad de lo
exigido. No se movió el límite para aprobarla.

No se construyó una corrección por viento: no había base para aplicarla a todo el país.

## 6. Dónde está el error

En 178 centrales de desarrollo:

- 68 % del error ocurre con el sol a más de 20° de altura y 62 % con cielo despejado.
- Las horas con algo de sol tras un cerro son 12 % del total y suman 6 % del error.
- Las centrales con más cerros o más árboles no son las peor estimadas: la correlación es 0,11 y 0,00.

La conclusión práctica es que mejorar el entorno no baja el error de forma apreciable. Hay que mirar lo que afecta a pleno sol y cambia de una central a otra: suciedad, fallas parciales, geometría y aerosoles.

## 7. Qué aportan los otros estudios

"Texto" significa que se leyó el artículo; "resumen" y "ficha", que solo se accedió a eso. Lo que viene de un resumen o una ficha no se usó para decidir nada.

| Estudio | Leído | Qué aporta | Qué hacemos |
|---|---|---|---|
| Sánchez Soler et al. 2026, [10.3390/app162412457](https://doi.org/10.3390/app162412457) | Texto | Seguidores en Atacama pierden 2,18 a 2,48 % al año por viento y 7,62 % en el peor mes. Se protegen sobre 40 km/h por diez minutos o ráfagas de 50 | Medido aquí, sección 4 |
| Molina, Falvey y Rondanelli 2017, [10.1038/s41598-017-13761-x](https://doi.org/10.1038/s41598-017-13761-x) | Texto | Radiación de Chile 2004 a 2016, a 90 m. Error horario de 20,8 %; sobreestima 1,8 % con nubes y 0,1 % despejado | Coincide con nuestro sesgo bajo nubes. No cubre nuestros meses |
| Cordero et al. 2018, [10.1038/s41598-018-32291-8](https://doi.org/10.1038/s41598-018-32291-8) | Texto | Un año sin limpiar cuesta 39 % en Arica, 18 % en Iquique, 7 % en Santiago y 3 % o menos en Calama, Copiapó y La Serena. Lluvia, llovizna y rocío limpian | Próxima corrección a probar |
| Olivares et al. 2020, [10.3390/en13153819](https://doi.org/10.3390/en13153819) | Parcial | En la costa de Atacama, 19 % menos de corriente tras cuatro meses. El polvo se acumula cada vez más lento | Da la forma de la curva de suciedad |
| Micheli et al. 2024, [10.1016/j.renene.2024.120317](https://doi.org/10.1016/j.renene.2024.120317) | Resumen | El tope del inversor esconde la suciedad, hasta 1 punto | El modelo ya aplica el tope después de las pérdidas |
| Ascencio-Vásquez et al. 2021, [10.1016/j.solener.2021.07.007](https://doi.org/10.1016/j.solener.2021.07.007) | Resumen | Perfiles diarios típicos de la flota chilena, que identifican el montaje | Comparar con el montaje que deducimos |
| Reyes Cerda y Cea Morales 2026, [10.5281/zenodo.21652187](https://doi.org/10.5281/zenodo.21652187) | Datos | El registro oficial limpio, 2022 a 2026 | Comparado hora a hora: en 73 centrales y 4.928 GWh coinciden |
| Del Hoyo, Rondanelli y Escobar 2020, [10.1016/j.renene.2019.10.005](https://doi.org/10.1016/j.renene.2019.10.005) | Ficha | Pérdidas por aerosoles en Santiago | Probar en la zona Centro |
| Trigo-González et al. 2019, [10.1016/j.renene.2018.12.014](https://doi.org/10.1016/j.renene.2018.12.014) | Ficha | Producción horaria con regresión que se traslada entre sitios | Posible segundo método |
| Soto-Valle y Usuba 2026, [10.3390/en19020334](https://doi.org/10.3390/en19020334) | Parcial | Reducciones eólicas de 7 a 13 % de la producción posible, 2022 a 2025 | Contexto |
| Castillejo-Cuberos, Cardemil y Escobar 2021, [10.3390/en14175352](https://doi.org/10.3390/en14175352) | Resumen | Irradiancia en el eclipse de 2019, ocho estaciones | Contexto |

## 8. Próximos pasos

En orden de lo que puede mover el error:

1. **Suciedad en la costa norte.** Una pérdida que crece con los días sin lluvia y vuelve a cero cuando llueve, con topes tomados de Cordero et al.
2. **Fallas parciales.** Detectar días en que una central entrega una fracción constante de lo normal.
3. **Aerosoles en la zona Centro**, que por sí sola no cumple la prueba 3. Se midió el 31 de diciembre y no conviene corregirlos por separado: [INVESTIGACION_AEROSOLES.md](INVESTIGACION_AEROSOLES.md).
4. **Curva de nubes por tipo de nubosidad**, para separar la costa del norte del resto. El efecto se midió el 30 de diciembre: [INVESTIGACION_NUBES.md](INVESTIGACION_NUBES.md).
5. **Viento con mejor resolución**, si alguien puede compartir datos de posición de los seguidores.

Cada una tendrá sus reglas escritas antes. La versión 4 sigue congelada hasta medirla con diciembre de 2026, el primer mes que el modelo no ha visto.
