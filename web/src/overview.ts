import { monthlyBars } from "./chart";
import { gwh, h, monthName, monthShort, num, pct, range, t, type Child } from "./dom";
import { overview, type Contrast, type Overview } from "./data";

export const badge = (ok: boolean) =>
  h("span", { class: `badge ${ok ? "ok" : "no"}` }, h("span", { "aria-hidden": "true" }, ok ? "✓" : "✕"), ok ? t("Pasa", "Pass") : t("No pasa", "Fail"));

const gateList = (o: Overview) => [o.gates.gate1, o.gates.gate2, o.gates.gate3, o.gates.gate4];

export function gateBanner(o: Overview): HTMLElement {
  const passed = gateList(o).filter((g) => g.pass).length, all = passed === 4;
  return h("p", { class: "banner" },
    h("strong", {}, t(`${passed} de 4 pruebas de validación aprobadas. `, `${passed} of 4 validation gates passed. `)),
    all
      ? t("Con las cuatro aprobadas, la brecha se puede leer como una estimación de vertimiento, siempre con su banda.",
          "With all four passed, the gap can be read as an estimate of curtailment, always with its band.")
      : t("Mientras falte alguna, estas cifras son una brecha de medición sin explicar, no una estimación de vertimiento.",
          "Until all pass, these figures are an unexplained measurement gap, not an estimate of curtailment."),
    " ", h("a", { href: "#/", click: (e: Event) => { e.preventDefault(); document.getElementById("gates")?.scrollIntoView(); } }, t("Ver las cuatro pruebas", "See the four gates")));
}

function figure(label: Child, value: string, unit: string, band: string | null, detail: Child) {
  return h("div", { class: "figure" }, h("dt", {}, label),
    h("dd", {}, h("span", { class: "value" }, value, " ", h("small", {}, unit)),
      h("span", { class: "band" }, band ? t(`Banda: ${band} ${unit}`, `Band: ${band} ${unit}`) : t("Dato publicado, sin banda", "Published data, no band")),
      h("span", { class: "detail" }, detail)));
}

type Check = [label: string, value: string, limit: string, ok: boolean];
function gate(n: number, title: string, question: string, pass: boolean, checks: Check[], extra?: string) {
  return h("li", { class: `gate ${pass ? "ok" : "no"}` },
    h("header", {}, h("h3", {}, `${n}. ${title}`), badge(pass)), h("p", {}, question),
    h("table", {}, h("thead", {}, h("tr", {}, [t("Criterio", "Criterion"), t("Resultado", "Result"), t("Exigido", "Required")].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", {}, checks.map(([a, b, c, ok]) => h("tr", {}, h("th", { scope: "row" }, a),
        h("td", {}, h("span", { class: ok ? "ok" : "no", "aria-label": ok ? t("cumple", "met") : t("no cumple", "not met"), role: "img" }, ok ? "✓" : "✕"), ` ${b}`), h("td", {}, c))))),
    extra && h("p", { class: "note" }, extra));
}

function gates(o: Overview) {
  const { gate1: a, gate2: b, gate3: c, gate4: d } = o.gates, L = o.limits;
  const months = Object.values(a.months), good = months.filter((m) => m.rmse <= L.rmse && m.mae <= L.mae && Math.abs(m.bias) <= L.bias).length;
  const p = (v: number, k = 1) => `${num(v, k)} %`, ci = (x: Contrast) => `${num(x.gap_pct_capacity, 2)} % (${range(num(x.interval_90[0], 2), num(x.interval_90[1], 2))})`;
  const [cl] = d.curtailable.interval_90, [pl, ph] = d.placebo.interval_90;
  return h("ol", { class: "gates" },
    gate(1, t("Reproduce las horas normales", "Reproduces normal hours"),
      t("Cuando nada limita a las plantas, ¿la estimación coincide con lo que inyectaron? Error de la flota, en % de su capacidad.",
        "When nothing limits the plants, does the estimate match what they injected? Fleet error, % of capacity."), a.pass, [
        ["RMSE", p(a.fleet.rmse), `≤ ${num(L.rmse)} %`, a.fleet.rmse <= L.rmse],
        ["MAE", p(a.fleet.mae), `≤ ${num(L.mae)} %`, a.fleet.mae <= L.mae],
        [t("Sesgo", "Bias"), p(a.fleet.bias), `± ${num(L.bias)} %`, Math.abs(a.fleet.bias) <= L.bias],
        [t("Meses dentro del límite", "Months within limits"), `${good} / ${months.length}`, `${months.length}`, good === months.length],
      ], t(`Es una prueba de la flota. Planta por planta, solo ${a.plants_passed} de ${a.plants_tested} cumplen los mismos límites: vea cada una en el explorador.`,
           `This is a fleet test. Plant by plant, ${a.plants_passed} of ${a.plants_tested} meet the same limits: see each one in the explorer.`)),
    gate(2, t("Dos métodos independientes coinciden", "Two independent methods agree"),
      t("El modelo físico y la envolvente empírica no comparten datos de irradiancia. ¿Dan lo mismo en horas despejadas?",
        "The physical model and the empirical envelope share no irradiance data. Do they agree in clear hours?"), b.pass, [
        ["MAE", p(b.fleet.mae), `≤ ${num(L.mae)} %`, b.fleet.mae <= L.mae],
        [t("Sesgo", "Bias"), p(b.fleet.bias), `± ${num(L.bias)} %`, Math.abs(b.fleet.bias) <= L.bias],
      ], t(`La envolvente es un techo (percentil 95), así que se espera que quede por encima. Contra la generación real en horas normales y despejadas, el modelo tiene un sesgo de ${num(b.against_output.model.bias, 1)} % y la envolvente de ${num(b.against_output.envelope.bias, 1)} %.`,
           `The envelope is a ceiling (95th percentile), so it is expected to sit above. Against real output in clear, normal hours the model's bias is ${num(b.against_output.model.bias, 1)} % and the envelope's is ${num(b.against_output.envelope.bias, 1)} %.`)),
    gate(3, t("Reproduce el total oficial", "Reproduces the official total"),
      t("En las horas que sí tienen registro, ¿la suma física se parece a la oficial? Detecta errores de unidades; no prueba exactitud, porque el registro hereda el error de su propio pronóstico.",
        "In hours that do have a registry entry, is the physical sum close to the official one? Catches unit errors; it does not prove accuracy, because the registry inherits the error of its own forecast."), c.pass, [
        [t("Física / registro", "Physical / registry"), num(c.ratio, 3), `${num(1 - L.gate3, 2)} – ${num(1 + L.gate3, 2)}`, Math.abs(c.ratio - 1) <= L.gate3],
      ], t(`${num(c.physical_gwh, 1)} GWh contra ${num(c.registry_gwh, 1)} GWh en ${c.plants} plantas comparables, sin descontar el sesgo del modelo; la cifra de arriba sí lo descuenta. Mes a mes, ${c.months_outside_tolerance} de ${Object.keys(c.months).length} quedan fuera del 15 %.`,
           `${num(c.physical_gwh, 1)} GWh against ${num(c.registry_gwh, 1)} GWh in ${c.plants} comparable plants, not corrected for model bias; the figure at the top is. Month by month, ${c.months_outside_tolerance} of ${Object.keys(c.months).length} are outside 15 %.`)),
    gate(4, t("La brecha sin registro no es error del modelo", "The unregistered gap is not model error"),
      t("Las plantas pequeñas que no reciben órdenes de reducción sirven de control: tienen el mismo sol y el mismo modelo, así que no deberían mostrar brecha. Brecha en % de la capacidad, con intervalo de 90 %.",
        "Small plants that receive no curtailment orders are the control group: same sun, same model, so they should show no gap. Gap in % of capacity, with a 90 % interval."), d.pass, [
        [t("Plantas con registro", "Plants in the registry"), ci(d.curtailable), t("mayor que 0", "above 0"), cl > 0],
        [t("Plantas de control", "Control plants"), ci(d.placebo), t("incluye el 0", "includes 0"), pl <= 0 && 0 <= ph],
        [t("Intervalos separados", "Intervals apart"), cl > ph ? t("sí", "yes") : t("se traslapan", "they overlap"), t("sí", "yes"), cl > ph],
        [t("Explica más el sistema (precio) que el modelo (nubes, sol, temperatura)", "The system (price) explains more than the model (cloud, sun, temperature)"),
          t(`R² +${num(d.r2_added_by_system, 3)} contra +${num(d.r2_added_by_model, 3)}`, `R² +${num(d.r2_added_by_system, 3)} against +${num(d.r2_added_by_model, 3)}`),
          t("sí", "yes"), d.r2_added_by_system > d.r2_added_by_model],
      ]));
}

function orders(r: Overview["orders"]): Child {
  if (!r) return false;
  const z = r.zero_price_without_registry, [a, b] = z.share_interval_90, share = z.share_where_day_ahead_was_not_above_output;
  return h("section", {}, h("h2", {}, t("Qué dicen las órdenes de despacho", "What the dispatch orders say")),
    h("p", {}, t(
      `El Coordinador publica cada instrucción que da a una planta, con la potencia ordenada y la que tenía disponible. Este modelo no las usa, así que sirven para contrastarlo. Del total de la brecha sin registro (${num(z.gap_gwh)} GWh), un ${pct(z.share_of_gap_under_limiting_order)} (${range(pct(a), pct(b))}) ocurre mientras una orden vigente limitaba a la planta.`,
      `The grid operator publishes every instruction it gives to a plant, with the power ordered and the power available. This model does not use them, so they can check it. Of the whole gap without a registry entry (${num(z.gap_gwh)} GWh), ${pct(z.share_of_gap_under_limiting_order)} (${range(pct(a), pct(b))}) falls while an order in force was limiting the plant.`)),
    h("dl", { class: "figures" },
      figure(t("Ordenado en esas horas", "Ordered in those hours"), gwh(z.ordered_gwh * 1e3), "GWh", null, t("Potencia que la orden permitía.", "Power the order allowed.")),
      figure(t("Inyectado", "Injected"), gwh(z.injected_gwh * 1e3), "GWh", null, t("Lo que las plantas entregaron.", "What the plants delivered.")),
      figure(t("Disponible según la orden", "Available, per the order"), gwh(z.stated_available_gwh * 1e3), "GWh", null,
        t(`Este modelo estima ${gwh(z.physical_gwh * 1e3)} GWh.`, `This model estimates ${gwh(z.physical_gwh * 1e3)} GWh.`))),
    share !== null && h("p", {}, t(
      `¿Por qué el registro anota cero ahí? Porque resta la generación al pronóstico del día anterior. En la muestra de ${num(z.hours_with_day_ahead_sample)} horas con pronóstico, este no superaba lo generado en un ${pct(share)} de los casos, y la resta da cero aunque la planta estuviera limitada.`,
      `Why does the registry read zero there? Because it subtracts generation from the day-ahead forecast. In the sample of ${num(z.hours_with_day_ahead_sample)} hours with a forecast, the forecast was not above output in ${pct(share)} of them, so the subtraction gives zero even though the plant was limited.`)),
    h("p", { class: "note" }, t(
      "La potencia disponible la informa sobre todo la telemetría de cada planta y suele ser alta cuando la planta opera sin límite, así que no reemplaza al modelo. Una orden puede deberse también a reservas o a la red local.",
      "Available power comes mostly from each plant's telemetry and tends to read high when the plant runs freely, so it does not replace the model. An order may also be due to reserves or to the local network.")));
}

function reference(r: Overview["reference"]): Child {
  if (!r?.unrestricted.reference_mae) return false;
  const u = r.unrestricted, rows: [string, typeof u.midday][] = [[t("Todas", "All"), u], [t("Mediodía (11 a 16)", "Midday (11 to 16)"), u.midday]];
  const p = (v?: number) => v === undefined ? "–" : `${num(v, 1)} %`;
  return h("section", {}, h("h2", {}, t("El pronóstico que define el registro", "The forecast behind the registry")),
    h("p", {}, t(
      "El registro oficial no anota órdenes: es el pronóstico del día anterior menos lo generado. Por eso su exactitud depende de ese pronóstico. En horas normales, cuando ambos pueden compararse con la generación real, el error medio fue:",
      "The official registry does not log orders: it is the day-ahead forecast minus generation, so it is as accurate as that forecast. In normal hours, when both can be checked against real generation, the mean error was:")),
    h("table", { class: "compact" }, h("thead", {}, h("tr", {}, [t("Horas", "Hours"), t("Pronóstico oficial", "Official forecast"), t("Este modelo", "This model"), t("Horas-planta", "Plant-hours")].map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", {}, rows.map(([name, e]) => h("tr", {}, h("th", { scope: "row" }, name), h("td", {}, p(e.reference_mae)), h("td", {}, p(e.physical_mae)), h("td", {}, num(e.hours)))))),
    h("p", { class: "note" }, t(
      `Error absoluto medio en % de la capacidad, ${r.plants} plantas, ${r.days.length} días de muestra. No es una competencia pareja: el pronóstico se hace un día antes y el modelo usa el sol que de verdad hubo.`,
      `Mean absolute error in % of capacity, ${r.plants} plants, ${r.days.length} sample days. It is not an even contest: the forecast is made a day earlier, while the model uses the sun that actually shone.`)));
}

export async function overviewView(): Promise<Child[]> {
  const o = await overview();
  const S = o.same_hours, Z = o.zero_price, C = Z.curtailable, P = Z.placebo;
  const [from, to] = o.period.map((d) => monthName(d.slice(0, 7)));
  const b = (x: { low: number; high: number }, k = 0) => range(gwh(x.low, k), gwh(x.high, k));
  const band = t("banda 5–95 %", "5–95 % band");
  const spans0 = C.low <= 0 && C.high >= 0;
  return [
    h("h1", {}, t("¿Cuánta energía solar pudo entregar el norte de Chile?", "How much solar energy could northern Chile have delivered?")),
    h("p", { class: "lead" }, t(
      `Este sitio estima con física y datos satelitales cuánta energía pudo entregar, hora a hora, cada una de ${o.plants} plantas solares de Antofagasta y Atacama. La compara con lo que inyectaron y con el registro oficial de reducciones del Coordinador Eléctrico Nacional; la diferencia es una brecha de medición y no dice nada sobre intenciones.`,
      `This site uses physics and satellite data to estimate how much energy each of ${o.plants} solar plants in Antofagasta and Atacama could have delivered, hour by hour. It compares that with what they injected and with the grid operator's official curtailment registry; the difference is a measurement gap and says nothing about intent.`)),
    gateBanner(o),
    h("section", {}, h("h2", {}, t(`Cifras, ${range(from, to)}`, `Figures, ${range(from, to)}`)),
      h("dl", { class: "figures main" },
        figure(t("Registro oficial", "Official registry"), gwh(S.registry), "GWh", null,
          t(`Reducciones anotadas en ${S.plants} plantas comparables.`, `Reductions recorded in ${S.plants} comparable plants.`)),
        figure(t("Brecha física en esas mismas horas", "Physical gap in those same hours"), gwh(S.gap), "GWh", b(S),
          t("Energía disponible estimada menos energía inyectada, sin el sesgo del modelo.", "Estimated available energy minus injected energy, net of model bias."))),
      h("dl", { class: "figures" },
        figure(t("Brecha sin registro, a precio cero", "Gap without registry entry, at zero price"), gwh(C.gap), "GWh", b(C),
          [t(`En ${C.plants} plantas que sí figuran en el registro.`, `In ${C.plants} plants that do appear in the registry.`), " ",
            spans0 && t("La banda incluye el cero.", "The band includes zero.")]),
        figure(t("La misma cuenta en plantas de control", "Same calculation in control plants"), gwh(P.gap), "GWh", b(P),
          t(`${P.plants} plantas que no están en el registro. Lo esperado es cerca de cero.`, `${P.plants} plants that are not in the registry. Close to zero is expected.`)),
        figure(t("Inyectado en total", "Injected in total"), gwh(o.injected), "GWh", null,
          t(`${o.plants} plantas, todas las horas.`, `${o.plants} plants, all hours.`))),
      h("p", { class: "note" }, t(
        "Las brechas descuentan el sesgo que el modelo muestra en horas normales. La banda de estas cifras es un intervalo de 90 % obtenido al remuestrear semanas. No cubre un error sistemático en los mediodías de verano, donde casi no hay horas normales con que comprobar el modelo.",
        "Gaps are net of the bias the model shows in normal hours. The band of these figures is a 90 % interval from resampling weeks. It does not cover a systematic error at summer middays, when there are almost no normal hours to check the model against."))),
    h("section", { class: "charts" },
      monthlyBars({
        title: t("Registro oficial y brecha física por mes", "Official registry and physical gap by month"),
        note: t(`GWh, en las horas con registro de ${S.plants} plantas comparables. La banda mensual suma los límites de cada hora y es más ancha que un intervalo de 90 %.`, `GWh, in hours with a registry entry, ${S.plants} comparable plants. The monthly band adds up hourly limits and is wider than a 90 % interval.`),
        months: Object.keys(S.months), unit: "GWh", fmt: (v) => num(v), name: monthName, short: monthShort, band,
        series: [{ label: t("Registro oficial", "Official registry"), color: "var(--registry)", value: (m) => S.months[m].registry / 1e3 },
                 { label: t("Brecha física", "Physical gap"), color: "var(--available)", value: (m) => S.months[m].gap / 1e3,
                   band: (m) => [S.months[m].low / 1e3, S.months[m].high / 1e3] }],
      }),
      monthlyBars({
        title: t("Brecha sin registro por mes", "Unregistered gap by month"),
        note: t("GWh, en horas de precio cero sin registro, corregida por el sesgo del modelo en horas normales. La banda mensual suma los límites de cada hora.",
                "GWh, in zero-price hours without a registry entry, corrected by the model's bias in normal hours. The monthly band adds up hourly limits."),
        months: Object.keys(C.months), unit: "GWh", fmt: (v) => num(v, Math.abs(v) < 10 && v % 1 ? 1 : 0), name: monthName, short: monthShort, band,
        series: [{ label: t("Plantas con registro", "Plants in the registry"), color: "var(--available)", value: (m) => C.months[m].gap / 1e3,
                   band: (m) => [C.months[m].low / 1e3, C.months[m].high / 1e3] },
                 { label: t("Plantas de control", "Control plants"), color: "var(--muted)", value: (m) => (P.months[m]?.gap ?? 0) / 1e3,
                   band: (m) => [(P.months[m]?.low ?? 0) / 1e3, (P.months[m]?.high ?? 0) / 1e3] }],
      })),
    orders(o.orders),
    reference(o.reference),
    h("section", { id: "gates" }, h("h2", {}, t("Las cuatro pruebas de validación", "The four validation gates")),
      h("p", {}, t("Los límites están declarados en el código y no se ajustan al resultado. Las que fallan se publican igual que las que pasan.",
                   "The limits are declared in the code and are not adjusted to the outcome. Those that fail are published just like those that pass.")),
      gates(o),
      h("p", { class: "note" }, t(
        `Fuera del cálculo quedaron ${num(o.excluded_hours.outage ?? 0)} horas-planta sin inyección en todo el día y ${num(o.excluded_hours.reduced ?? 0)} con la planta parcialmente disponible. ${pct(o.storage_plants / o.plants)} de las plantas tienen baterías y no entran en las brechas; tampoco ${o.understated_plants} que casi siempre están limitadas y nunca mostraron su capacidad completa. El resto son las comparables.`,
        `Left out: ${num(o.excluded_hours.outage ?? 0)} plant-hours with no output all day and ${num(o.excluded_hours.reduced ?? 0)} with the plant partly available. ${pct(o.storage_plants / o.plants)} of the plants have storage and are not part of the gaps; nor are ${o.understated_plants} that are limited almost always and never showed their full capacity. The rest are the comparable ones.`))),
  ];
}
