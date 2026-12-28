import { h, num, pct, t, type Child } from "./dom";
import { overview } from "./data";

export async function methodView(): Promise<Child[]> {
  const o = await overview(), L = o.limits, g = o.gates;
  const failed = [g.gate1, g.gate2, g.gate3, g.gate4].flatMap((x, i) => (x.pass ? [] : [i + 1]));
  const item = (a: string, b: string) => h("li", {}, h("strong", {}, a), " ", b);
  return [
    h("div", { class: "hero" }, h("h1", {}, t("Método y límites", "Method and limits"))),
    h("section", { class: "prose" },
      h("h2", {}, t("Cómo se calcula", "How it is calculated")),
      h("ol", {},
        item(t("Física.", "Physics."), t("La irradiancia satelital de cada hora se reparte en pasos de diez minutos y se pasa a la luz que recibe el panel, la temperatura de la celda y la potencia, con un tope en la capacidad observada de la planta. Con nubes el satélite ve más sol del que llega: se descuenta con una sola curva para todo el país, que depende solo de cuán despejado está el cielo.",
          "Hourly satellite irradiance is spread over ten-minute steps and turned into light on the panel, cell temperature and power, capped at the plant's observed capacity. Under cloud the satellite sees more sun than arrives: one curve for the whole country, which depends only on how clear the sky is, takes that out.")),
        item(t("Calibración.", "Calibration."), t(`Para cada planta se ajustan el tipo de montaje, su inclinación o seguimiento, un desfase de minutos y la potencia de paneles por inversor. Se usan las horas sin restricción: de día, sin registro y con precio sobre ${num(L.price_free)} USD/MWh. Los meses cercanos pesan más y el mes que se estima nunca participa en su propio ajuste.`,
          `Each plant gets a mount type, a tilt or tracking design, a shift in minutes and a panel-to-inverter ratio, fitted on unrestricted hours: daylight, no registry entry and price above ${num(L.price_free)} USD/MWh. Nearby months weigh more, and the month being estimated never takes part in its own fit.`)),
        item(t("Segundo método.", "Second method."), t("Una envolvente empírica: lo máximo que la planta suele entregar con el sol en esa posición. No usa irradiancia, así que sus errores son de otra naturaleza.",
          "An empirical envelope: the most the plant usually delivers with the sun in that position. It uses no irradiance, so its errors are of a different kind.")),
        item(t("Comparación.", "Comparison."), t("El registro oficial solo elige qué horas son normales; sus valores nunca entran en la estimación. Se comparan al final.",
          "The official registry only selects which hours are normal; its values never enter the estimate. They are compared at the end."))),
      h("h2", {}, t("Cómo leer la banda", "How to read the band")),
      h("p", {}, t("La banda contiene el 90 % de los errores horarios observados en las horas sin restricción de cada planta. En los totales se suman los límites de cada hora, lo que da una banda más ancha que un intervalo de 90 %. Si incluye el cero, la brecha podría no existir.",
        "The band holds 90 % of the hourly errors seen in each plant's unrestricted hours. In totals the hourly limits are added up, which gives a band wider than a 90 % interval. If it includes zero, there may be no gap.")),
      h("h2", {}, t("Cómo se clasifica cada hora", "How each hour is classed")),
      h("ul", {},
        item(t("Con registro:", "Registry entry:"), t("el Coordinador anotó una reducción para esa planta.", "the grid operator recorded a reduction for that plant.")),
        item(t("Sin restricción:", "Unrestricted:"), t(`sin registro y con precio sobre ${num(L.price_free)} USD/MWh.`, `no entry and price above ${num(L.price_free)} USD/MWh.`)),
        item(t("Precio cero, sin registro:", "Zero price, no entry:"), t(`precio de hasta ${num(L.price_zero)} USD/MWh y ninguna reducción anotada.`, `price up to ${num(L.price_zero)} USD/MWh and no reduction recorded.`)),
        item(t("Excluidas:", "Left out:"), t(`días sin ninguna inyección y períodos en que el máximo de ${L.reduced_days} días queda bajo el ${pct(L.reduced_ratio)} de lo estimado. Se tratan como fallas o mantenimiento.`,
          `days with no output and periods when the ${L.reduced_days}-day peak is below ${pct(L.reduced_ratio)} of the estimate. They are treated as faults or maintenance.`))),
      h("h2", {}, t("Límites", "Limits")),
      h("ul", {},
        item(t("Es una brecha, no una acusación.", "It is a gap, not an accusation."), t("Puede venir de reducciones no anotadas, de decisiones económicas de la planta, de suciedad, de fallas o de error del modelo. El Coordinador indica el motivo de cada orden, pero no todas las horas tienen una orden que limite.",
          "It may come from unrecorded reductions, the plant's own economic decisions, soiling, faults or model error. The operator states the reason of each order, but not every hour has a limiting order.")),
        failed.length ? item(t("Hay pruebas que no pasan.", "Some gates fail."), t(`Hoy no pasa${failed.length > 1 ? "n" : ""} la${failed.length > 1 ? "s" : ""} número ${failed.join(" y ")}. Por eso ninguna cifra se presenta como vertimiento.`,
          `Today number ${failed.join(" and ")} do${failed.length > 1 ? "" : "es"} not pass. That is why no figure is presented as curtailment.`)) : null,
        item(t("Sirve más para la flota que para una planta.", "Better for the fleet than for one plant."), t(`${g.gate1.plants_passed} de ${g.gate1.plants_tested} plantas cumplen por sí solas los límites de error; el error mediano es ${num(g.gate1.median_plant_mae, 1)} % de la capacidad.`,
          `${g.gate1.plants_passed} of ${g.gate1.plants_tested} plants meet the error limits on their own; the median error is ${num(g.gate1.median_plant_mae, 1)} % of capacity.`)),
        item(t("Baterías.", "Storage."), t(`${o.storage_plants} plantas con almacenamiento se muestran, pero no entran en las brechas: su inyección no coincide con el sol.`,
          `${o.storage_plants} plants with storage are shown but left out of the gaps: their injection does not follow the sun.`)),
        o.understated_plants ? item(t("Plantas casi siempre limitadas.", "Plants limited almost always."), t(`${o.understated_plants} plantas del registro nunca mostraron el 75 % de su capacidad. Su estimación es un mínimo y no entran en los totales.`,
          `${o.understated_plants} plants in the registry never showed 75 % of their capacity. Their estimate is a lower bound and they are left out of the totals.`)) : null,
        item(t("Alcance.", "Scope."), t("Solo energía solar, en todo Chile. El satélite se equivoca más con nubes. La corrección quita la mayor parte de ese error, no todo: el resumen muestra el error de cada zona.", "Solar only, all of Chile. The satellite is less accurate under cloud. The correction takes out most of that error, not all: the overview shows the error of each zone."))),
      h("h2", {}, t("Fuentes", "Sources")),
      h("ul", {},
        h("li", {}, t("Generación, registro de reducciones, costo marginal y catálogo de plantas: ", "Generation, curtailment registry, marginal cost and plant catalogue: "), h("a", { href: "https://www.coordinador.cl/" }, "Coordinador Eléctrico Nacional"), "."),
        h("li", {}, t("Irradiancia satelital: ", "Satellite irradiance: "), h("a", { href: "https://open-meteo.com/" }, "Open-Meteo"), "."),
        h("li", {}, t("Temperatura y viento: ", "Temperature and wind: "), h("a", { href: "https://power.larc.nasa.gov/" }, "NASA POWER"), "."),
        h("li", {}, t("Límites de error: Norma Técnica de Coordinación y Operación (CNE), art. 2-93.", "Error limits: Norma Técnica de Coordinación y Operación (CNE), art. 2-93."))),
      h("p", {}, h("a", { href: "https://github.com/Schuchhardt/curtailment-cl" }, t("Código y método completo", "Code and full method")))),
  ];
}
