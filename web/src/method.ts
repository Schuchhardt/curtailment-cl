import { onView } from "./depth";
import { h, num, pct, s, t, type Child } from "./dom";
import { overview } from "./data";
import { url } from "./links";
import { gatesChanged, gatesIntro, trust } from "./simple";

export async function methodView(): Promise<Child[]> {
  const o = await overview(), L = o.limits, g = o.gates;
  const failed = [g.gate1, g.gate2, g.gate3, g.gate4].flatMap((x, i) => (x.pass ? [] : [i + 1]));
  const item = (a: string, ...b: Child[]) => h("li", {}, h("strong", {}, a), " ", b);
  return [
    h("div", { class: "hero" }, h("h1", {}, t("Metodología, validación y límites", "Method, validation and limits"))),
    h("section", {}, h("h2", {}, t("El método en cuatro pasos", "The method in four steps")), steps([g.gate1, g.gate2, g.gate3, g.gate4].map((x) => x.pass))),
    h("section", { id: "gates" }, h("h2", {}, t("No basta con estimar. También hay que comprobar.", "Estimating is not enough. It also has to be checked.")),
      h("p", { class: "lead" }, gatesIntro()), h("p", {}, gatesChanged()), trust(o)),
    h("section", { class: "prose" },
      h("h2", {}, t("Cómo se calcula", "How it is calculated")),
      h("ol", {},
        item(t("Física.", "Physics."), t("La radiación satelital de cada hora (irradiancia) se reparte en pasos de diez minutos y se convierte en la luz que recibe el panel, la temperatura de la celda y la potencia, con un tope en la capacidad observada de la central. Con nubes el satélite ve más sol del que llega: se descuenta con una sola curva para todo el país, que depende solo de cuán despejado está el cielo.", "Hourly satellite irradiance is spread over ten-minute steps and turned into light on the panel, cell temperature and power, capped at the plant's observed capacity. Under cloud the satellite sees more sun than arrives: one curve for the whole country, which depends only on how clear the sky is, takes that out.")),
        item(t("Calibración.", "Calibration."), t(`Para cada central se ajustan el tipo de montaje (con seguidor o fijo), su inclinación o seguimiento, un desfase de minutos y la potencia de paneles por inversor. A las estructuras fijas se les supone orientación al norte. Se usan las horas sin restricción: de día, sin registro y con precio sobre ${num(L.price_free)} USD/MWh. Los meses cercanos pesan más y el mes que se estima nunca participa en su propio ajuste.`, `Each plant gets a mount type (tracker or fixed), a tilt or tracking design, a shift in minutes and a panel-to-inverter ratio. Fixed structures are assumed to face north. The fit uses unrestricted hours: daylight, no registry entry and price above ${num(L.price_free)} USD/MWh. Nearby months weigh more, and the month being estimated never takes part in its own fit.`)),
        item(t("Segundo método.", "Second method."), t("Una envolvente empírica: lo máximo que la central suele entregar con el sol en esa posición. No usa radiación, así que sus errores son de otra naturaleza. Ambos métodos se ajustan con la generación de la propia central, y en eso no son independientes.", "An empirical envelope: the most the plant usually delivers with the sun in that position. It uses no irradiance, so its errors are of a different kind. Both methods are fitted on the plant's own generation, and in that they are not independent.")),
        item(t("Comparación.", "Comparison."), t("El registro oficial solo sirve para elegir qué horas son normales; sus valores nunca entran en la estimación. Se comparan al final.", "The official registry is only used to choose which hours are normal; its values never enter the estimate. They are compared at the end."))),
      h("h2", {}, t("Cómo leer la banda", "How to read the band")),
      h("p", {}, t("La banda de cada hora contiene el 90 % de los errores observados en las horas sin restricción de esa central. En las tablas y gráficos mensuales se suman los límites de cada hora, lo que da una banda más ancha que un intervalo de 90 %. En los totales del período, el intervalo de 90 % se calcula al remuestrear semanas. Si una banda incluye el cero, la brecha podría no existir. Ninguna cubre necesariamente un error sistemático del modelo.", "The band of each hour holds 90 % of the errors seen in that plant's unrestricted hours. In monthly tables and charts the hourly limits are added up, which gives a band wider than a 90 % interval. In totals for the period the 90 % interval comes from resampling weeks. If a band includes zero, there may be no gap. None of them necessarily covers a systematic error of the model.")),
      h("h2", {}, t("Cómo se clasifica cada hora", "How each hour is classed")),
      h("ul", {},
        item(t("Con registro:", "Registry entry:"), t("el Coordinador anotó una reducción para esa central.", "the grid operator recorded a reduction for that plant.")),
        item(t("Sin restricción:", "Unrestricted:"), t(`sin registro y con precio sobre ${num(L.price_free)} USD/MWh.`, `no entry and price above ${num(L.price_free)} USD/MWh.`)),
        item(t("Precio cero, sin registro:", "Zero price, no entry:"), t(`precio de hasta ${num(L.price_zero)} USD/MWh y ninguna reducción anotada.`, `price up to ${num(L.price_zero)} USD/MWh and no reduction recorded.`)),
        item(t("Excluidas:", "Left out:"), t(`días sin ninguna inyección y períodos en que el máximo de ${L.reduced_days} días queda bajo el ${pct(L.reduced_ratio)} de lo estimado. Se tratan como fallas o mantenimiento.`,
          `days with no output and periods when the ${L.reduced_days}-day peak is below ${pct(L.reduced_ratio)} of the estimate. They are treated as faults or maintenance.`))),
      h("h2", {}, t("Límites", "Limits")),
      h("ul", {},
        item(t("Una brecha no es un vertimiento demostrado.", "A gap is not proven curtailment."), t("Puede venir de reducciones no anotadas, de decisiones de operación de la central, de límites locales de la red, de pruebas, de suciedad, de fallas cortas o de error del modelo. Un precio cero no basta para distinguirlas. No dice nada sobre la intención de nadie.", "It may come from unrecorded reductions, the plant's operating decisions, local network limits, testing, soiling, short faults or model error. A zero price is not enough to tell them apart. It says nothing about anyone's intent.")),
        item(t("Las órdenes ayudan, pero no lo explican todo.", "Orders help, but do not explain everything."), t("Las instrucciones de despacho muestran cuándo había una orden de limitar. El Coordinador declara un motivo, pero no siempre permite conocer la causa exacta, y no todas las horas con brecha tienen una orden.",
          "Dispatch instructions show when there was an order to limit. The grid operator states a reason, but it does not always tell the exact cause, and not every hour with a gap has an order.")),
        item(t("El registro oficial tiene su propio error.", "The official registry has its own error."), t("No es una anotación directa de cada orden: es el pronóstico del día anterior menos la generación real, así que hereda el error de ese pronóstico.",
          "It is not a direct log of each order: it is the day-ahead forecast minus real generation, so it inherits the error of that forecast.")),
        item(t("Los mediodías de verano son difíciles de comprobar.", "Summer middays are hard to check."), t("El precio es casi cero la mayoría de los días, así que quedan pocas horas sin restricción con que medir el error del modelo justo cuando hay más sol.",
          "The price is near zero on most days, so few unrestricted hours are left to measure the model error just when there is most sun.")),
        failed.length ? item(t("Hay pruebas que no pasan.", "Some tests fail."), t(`Hoy no pasa${failed.length > 1 ? "n" : ""} la${failed.length > 1 ? "s" : ""} número ${failed.join(" y ")}. Por eso ninguna diferencia se presenta como vertimiento.`, `Today number ${failed.join(" and ")} do${failed.length > 1 ? "" : "es"} not pass. That is why no difference is presented as curtailment.`)) : null,
        item(t("Es más precisa para la flota que para una central.", "More accurate for the fleet than for one plant."), t(`${g.gate1.plants_passed} de ${g.gate1.plants_tested} centrales cumplen por sí solas los límites de error; el error mediano es de ${num(g.gate1.median_plant_mae, 1)} % de la capacidad. Revise el error de la central antes de usar su cifra.`, `${g.gate1.plants_passed} of ${g.gate1.plants_tested} plants meet the error limits on their own; the median error is ${num(g.gate1.median_plant_mae, 1)} % of capacity. Check the error of the plant before using its figure.`)),
        item(t("Baterías.", "Storage."), t(`${o.storage_plants} centrales con almacenamiento se muestran, pero no entran en las brechas: su inyección no coincide con el sol.`,
          `${o.storage_plants} plants with storage are shown but left out of the gaps: their injection does not follow the sun.`)),
        o.understated_plants ? item(t("Centrales casi siempre limitadas.", "Plants limited almost always."), t(`${o.understated_plants} centrales del registro nunca mostraron el 75 % de su capacidad. Su estimación es un mínimo y no entran en los totales.`,
          `${o.understated_plants} plants in the registry never showed 75 % of their capacity. Their estimate is a lower bound and they are left out of the totals.`)) : null,
        item(t("Alcance.", "Scope."), t("Solo energía solar, de Arica a Los Ríos.", "Solar only, from Arica to Los Ríos.")),
        item(t("Nubes.", "Cloud."), t("La radiación que estima el satélite puede diferir de la que recibe la central, sobre todo bajo nubes. La corrección quita la mayor parte de ese error, no todo: la portada muestra el error de cada zona.",
          "The irradiance the satellite estimates can differ from what the plant receives, above all under cloud. The correction takes out most of that error, not all: the home page shows the error of each zone.")),
        item(t("Viento y entorno.", "Wind and surroundings."), t("El modelo no incluye cerros, árboles ni construcciones, ni los seguidores que se ponen horizontales con viento fuerte. ", "The model leaves out hills, trees and buildings, and trackers that go flat in strong wind. "),
          h("a", { href: url("investigacion") }, t("Medimos cuánto podrían explicar", "We measured how much they could explain")), ".")),
      h("h2", {}, t("Fuentes", "Sources")),
      h("p", {}, t("Estos son los datos originales. La energía disponible, las bandas y las brechas son cálculos de este proyecto, que no está afiliado al Coordinador.", "These are the original data. Available energy, bands and gaps are calculations of this project, which is not affiliated with the grid operator.")),
      h("ul", {},
        h("li", {}, t("Generación, registro de reducciones, costo marginal y catálogo de centrales: ", "Generation, curtailment registry, marginal cost and plant catalogue: "), h("a", { href: "https://www.coordinador.cl/" }, "Coordinador Eléctrico Nacional"), "."),
        h("li", {}, t("Irradiancia satelital: ", "Satellite irradiance: "), h("a", { href: "https://open-meteo.com/" }, "Open-Meteo"), t(". Antes de abril de 2025: ", ". Before April 2025: "), h("a", { href: "https://nsrdb.nrel.gov/" }, "NSRDB (NREL)"), "."),
        h("li", {}, t("Temperatura y viento: ", "Temperature and wind: "), h("a", { href: "https://power.larc.nasa.gov/" }, "NASA POWER"), "."),
        h("li", {}, t("Límites de error: Norma Técnica de Coordinación y Operación (CNE), art. 2-93.", "Error limits: Norma Técnica de Coordinación y Operación (CNE), art. 2-93."))),
      h("p", {}, h("a", { href: "https://github.com/Schuchhardt/vertimiento-cl" }, t("Código y metodología completa", "Code and full method")))),
  ];
}

function steps(gates: boolean[]) {
  const card = (n: number, title: string, text: string, ...art: SVGElement[]) => h("li", { style: `--i:${n}` },
    s("svg", { viewBox: "0 0 160 90", "aria-hidden": "true" }, ...art), h("h3", {}, `${n}. ${title}`), h("p", {}, text));
  const panel = (y: number) => s("path", { class: "art-panel", d: `M58 ${y}h44l10 26H48z` });
  return onView(h("ol", { class: "steps" },
    card(1, t("Estimamos la radiación solar", "We estimate the solar irradiance"), t("Con información satelital, para cada central y cada hora.", "From satellite information, for each plant and each hour."),
      s("circle", { class: "art-sun", cx: 80, cy: 45, r: 17 }), s("path", { class: "art-rays", d: "M80 14v8M80 68v8M49 45h8M103 45h8M58 23l6 6M96 61l6 6M102 23l-6 6M64 61l-6 6" })),
    card(2, t("Calculamos cuánto podía producir cada central", "We calculate how much each plant could produce"), t("Un modelo físico considera la potencia, el tipo de montaje y la inclinación de los paneles, junto con la temperatura y el viento.", "A physical model takes into account the capacity, the mount type and the tilt of the panels, along with temperature and wind."),
      s("path", { class: "art-rays", d: "M66 10l6 22M88 10l6 22" }), panel(40), s("path", { class: "art-line", d: "M80 66v14M68 80h24" })),
    card(3, t("Comparamos con lo que realmente inyectó", "We compare with what it actually injected"), t("Contrastamos la estimación con la generación real y con las reducciones del registro oficial. Ambas son datos publicados.", "We compare the estimate with real generation and with the reductions in the official registry. Both are published data."),
      s("path", { fill: "var(--sun)", d: "M20 80C45 78 45 12 80 12S115 78 140 80z", stroke: "var(--ink)" }), s("path", { fill: "var(--injected)", d: "M20 80C45 78 50 40 80 40S115 78 140 80z" })),
    card(4, t("Comprobamos si la diferencia es confiable", "We check whether the difference is reliable"), t("Cuatro pruebas buscan errores del modelo, para no atribuir toda diferencia a restricciones del sistema.", "Four tests look for model errors, so that not every difference is put down to restrictions of the system."),
      ...[0, 1, 2, 3].map((i) => s("rect", { class: "art-box", x: 14 + i * 35, y: 32, width: 27, height: 27, rx: 6 })), ...gates.map((ok, i) => s("path", { class: "art-line", d: ok ? `M${21 + i * 35} 46l5 6 9-12` : `M${22 + i * 35} 40l11 11m0-11l-11 11` })))));
}
