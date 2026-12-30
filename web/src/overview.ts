import { chart, column, monthlyBars, scale, smooth, table, ticks, yAxis } from "./chart";
import { gwh, h, monthName, monthShort, num, pct, range, s, t, type Child } from "./dom";
import { calm, deep } from "./depth";
import { url } from "./links";
import { gateNames, gatesChanged, gatesIntro, measuresAgree, northShare, outOf100, reasons, trust, twoMeasures, whenMap, whereMap } from "./simple";
import { plantDots } from "./sky";
import { history } from "./history";
import { historyData, overview, type Contrast, type Overview } from "./data";

const REPO = "https://github.com/Schuchhardt/vertimiento-cl";
export const badge = (ok: boolean) =>
  h("span", { class: `badge ${ok ? "ok" : "no"}` }, h("span", { "aria-hidden": "true" }, ok ? "✓" : "✕"), ok ? t("Pasa", "Pass") : t("No pasa", "Fail"));

const gateList = (o: Overview) => [o.gates.gate1, o.gates.gate2, o.gates.gate3, o.gates.gate4];

export function gateBanner(o: Overview): HTMLElement {
  const passed = gateList(o).filter((g) => g.pass).length, all = passed === 4;
  return h("p", { class: "banner" },
    h("strong", {}, t(`${passed} de 4 pruebas de validación aprobadas. `, `${passed} of 4 validation tests passed. `)),
    all
      ? t("Con las cuatro aprobadas, la diferencia entre energía disponible e inyectada se puede leer como una estimación de vertimiento, siempre con su banda.", "With all four passed, the difference between available and injected energy can be read as an estimate of curtailment, always with its band.")
      : t("Mientras falte alguna, la diferencia entre energía disponible e inyectada es una brecha no explicada, no una estimación de vertimiento.", "Until all pass, the difference between available and injected energy is an unexplained gap, not an estimate of curtailment."),
    " ", h("a", { href: "#gates" }, t("Ver las cuatro pruebas", "See the four tests")));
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

/** A real limit on control plants, which is not model error. The figure is of that month alone: tools/limited_pmgd.py. */
const capped = (o: Overview) => o.months.includes("2026-11") && t("Unos 19 GWh son de centrales pequeñas que el Coordinador sí limitó, al 15 % de su capacidad, tras una falla del 8 de noviembre de 2026.",
  "About 19 GWh come from small plants that the grid operator did limit, to 15 % of their capacity, after a fault on 8 November 2026.");

function gates(o: Overview) {
  const { gate1: a, gate2: b, gate3: c, gate4: d } = o.gates, L = o.limits;
  const months = Object.values(a.months), good = months.filter((m) => m.rmse <= L.rmse && m.mae <= L.mae && Math.abs(m.bias) <= L.bias).length;
  const p = (v: number, k = 1) => `${num(v, k)} %`, ci = (x: Contrast) => `${num(x.gap_pct_capacity, 2)} % (${range(num(x.interval_90[0], 2), num(x.interval_90[1], 2))})`;
  const [cl] = d.curtailable.interval_90, [pl, ph] = d.placebo.interval_90, [hl, hh] = d.placebo_held_out.interval_90;
  const apart = Object.entries(d.placebo_by_zone).filter(([, x]) => x.interval_90[0] > 0 || x.interval_90[1] < 0).map(([k, x]) => `${t(ZONES[k][0], ZONES[k][1])} ${ci(x)}`).join("; ");
  const names = gateNames();
  return h("ol", { class: "gates" },
    gate(1, names[0],
      t("En las horas sin restricción, ¿la estimación coincide con lo que se inyectó? Error de la flota, en % de su capacidad.", "In unrestricted hours, does the estimate match what was injected? Fleet error, % of capacity."), a.pass, [
        ["RMSE", p(a.fleet.rmse), `≤ ${num(L.rmse)} %`, a.fleet.rmse <= L.rmse],
        ["MAE", p(a.fleet.mae), `≤ ${num(L.mae)} %`, a.fleet.mae <= L.mae],
        [t("Sesgo", "Bias"), p(a.fleet.bias), `± ${num(L.bias)} %`, Math.abs(a.fleet.bias) <= L.bias],
        [t("Meses dentro del límite", "Months within limits"), `${good} / ${months.length}`, `${months.length}`, good === months.length],
      ], t(`Es una prueba de la flota. Central por central, ${a.plants_passed} de ${a.plants_tested} cumplen los mismos límites: revise cada una en el explorador.`, `This is a fleet test. Plant by plant, ${a.plants_passed} of ${a.plants_tested} meet the same limits: check each one in the explorer.`)),
    gate(2, names[1],
      t("El modelo físico usa radiación satelital. La envolvente empírica no: toma lo máximo que la central suele entregar con el sol en esa posición. ¿Dan lo mismo en horas despejadas?", "The physical model uses satellite irradiance. The empirical envelope does not: it takes the most the plant usually delivers with the sun in that position. Do they agree in clear hours?"), b.pass, [
        ["MAE", p(b.fleet.mae), `≤ ${num(L.mae)} %`, b.fleet.mae <= L.mae],
        [t("Sesgo", "Bias"), p(b.fleet.bias), `± ${num(L.bias)} %`, Math.abs(b.fleet.bias) <= L.bias],
      ], t(`Se compara techo con techo: el percentil 95 de lo generado y el mismo percentil del modelo. La versión 1 comparaba ese techo con el valor central del modelo y no pasaba. La definición se cambió después de ver ese resultado; con la anterior, el error es ${num(b.against_central_estimate.mae, 1)} %.`, `Like is compared with like: the 95th percentile of output and the same percentile of the model. Version 1 compared that ceiling with the model's central value and failed. The definition was changed after seeing that result; with the earlier one the error is ${num(b.against_central_estimate.mae, 1)} %.`)),
    gate(3, names[2],
      t("En las horas con registro, ¿la suma estimada se parece a la oficial? Detecta errores de unidades o de escala. No prueba exactitud, porque el registro hereda el error de su propio pronóstico.", "In hours with a registry entry, is the estimated sum close to the official one? It catches errors of units or scale. It does not prove accuracy, because the registry inherits the error of its own forecast."), c.pass, [
        [t("Estimación / registro", "Estimate / registry"), num(c.ratio, 3), `${num(1 - L.gate3, 2)} – ${num(1 + L.gate3, 2)}`, Math.abs(c.ratio - 1) <= L.gate3],
      ], t(`${num(c.physical_gwh, 1)} GWh contra ${num(c.registry_gwh, 1)} GWh en ${c.plants} centrales comparables, sin descontar el sesgo del modelo; la cifra de arriba sí lo descuenta. Mes a mes, ${c.months_outside_tolerance} de ${Object.keys(c.months).length} quedan fuera del 15 %.`,
           `${num(c.physical_gwh, 1)} GWh against ${num(c.registry_gwh, 1)} GWh in ${c.plants} comparable plants, not corrected for model bias; the figure at the top is. Month by month, ${c.months_outside_tolerance} of ${Object.keys(c.months).length} are outside 15 %.`)),
    gate(4, names[3],
      t("Las centrales pequeñas que no figuran en el registro sirven de control: usan el mismo modelo, así que no deberían mostrar brecha. Brecha en % de la capacidad, con intervalo de 90 %.",
        "Small plants that are not in the registry are the control group: same model, so they should show no gap. Gap in % of capacity, with a 90 % interval."), d.pass, [
        [t("Centrales con registro", "Plants in the registry"), ci(d.curtailable), t("mayor que 0", "above 0"), cl > 0],
        [t("Centrales de control", "Control plants"), ci(d.placebo), t("incluye el 0", "includes 0"), pl <= 0 && 0 <= ph],
        [t("Mitad que no se usó para corregir las nubes", "Half not used to correct for cloud"), ci(d.placebo_held_out), t("incluye el 0", "includes 0"), hl <= 0 && 0 <= hh],
        [t("Intervalos separados", "Intervals apart"), cl > Math.max(ph, hh) ? t("sí", "yes") : t("se traslapan", "they overlap"), t("sí", "yes"), cl > Math.max(ph, hh)],
        [t("Explica más el sistema (precio) que el modelo (nubes, sol, temperatura)", "The system (price) explains more than the model (cloud, sun, temperature)"),
          t(`R² +${num(d.r2_added_by_system, 3)} contra +${num(d.r2_added_by_model, 3)}`, `R² +${num(d.r2_added_by_system, 3)} against +${num(d.r2_added_by_model, 3)}`),
          t("sí", "yes"), d.r2_added_by_system > d.r2_added_by_model],
      ], apart ? t(`Vale para el país. Por separado, las centrales de control de algunas zonas no incluyen el cero, así que ahí queda error del modelo: ${apart}.`, `It holds for the country. On their own, the control plants of some zones do not include zero, so some model error remains there: ${apart}.`) : undefined));
}

/** Mean day of one month: the dome is what the sun allowed, the solid part what was delivered. One scale for every month. */
interface Stage { upTo: (hour: number | null) => void }
function dayDome(o: Overview, m: string, top: number, stage: (x: Stage) => void) {
  const d = o.day[m], gw = (v: number) => `${num(v / 1e3, 2)} GW`, hour = (i: number) => `${i}:00–${i + 1}:00`;
  const sum = (c: number[]) => c.reduce((a, v) => a + v, 0) / 1e3;
  const gap = sum(d.available) - sum(d.injected);
  return chart({
    title: t(`Un día medio de ${monthName(m)}, en GW: ${o.zero_price.curtailable.plants} centrales del registro`, `An average day in ${monthName(m)}, in GW: ${o.zero_price.curtailable.plants} plants in the registry`),
    note: t(`${num(sum(d.available), 1)} GWh disponibles, según la estimación, y ${num(sum(d.injected), 1)} inyectados. Diferencia: ${num(gap, 1)} GWh (banda: ${range(num(d.low / 1e3, 1), num(d.high / 1e3, 1))}).`, `${num(sum(d.available), 1)} GWh available, by the estimate, and ${num(sum(d.injected), 1)} injected. Difference: ${num(gap, 1)} GWh (band: ${range(num(d.low / 1e3, 1), num(d.high / 1e3, 1))}).`),
    height: 350, count: 24, start: 12,
    draw(w, height) {
      const tk = ticks(0, top), y = scale(0, tk.at(-1)!, height - 30, 34), x = scale(5, 22, 34, w - 8);
      const at = Array.from({ length: 24 }, (_, i) => i).filter((i) => i >= 5 && i < 22);
      const pts = (c: number[]) => at.map((i) => [x(i + 0.5), y(c[i])] as const);
      const could = smooth(pts(d.available)), area = (c: number[]) => `${smooth(pts(c)).d}L${x(21.5)} ${y(0)}L${x(5.5)} ${y(0)}Z`;
      // Label where the difference is widest, away from the edges of the dome
      const peak = (w < 480 ? [12, 13] : [11, 12, 13, 14, 15]).reduce((a, i) => (d.available[i] - d.injected[i] > d.available[a] - d.injected[a] ? i : a));
      const mid = y(d.injected[peak]) - y(d.available[peak]);
      // The day so far: both areas are cut at the hour, and the sun rides on what it allows
      const cut = s("rect", { x: 0, y: 0, width: w, height }), sun = s("g", { class: "sun", visibility: "hidden" }, s("circle", { r: 20, class: "glow" }), s("circle", { r: 11 }));
      const clock = s("text", { class: "direct", y: 12, visibility: "hidden", "text-anchor": "middle" });
      const labels = [
        mid > 30 ? s("text", { class: "direct on-sun", x: x(peak + 0.5), y: y((d.available[peak] + d.injected[peak]) / 2), dy: "0.32em", "text-anchor": "middle" }, t("Diferencia estimada", "Estimated difference")) : null,
        s("text", { class: "direct on-deep", x: x(13), y: y(0) - 16, "text-anchor": "middle" }, t("Energía inyectada", "Injected energy"))].filter((e) => e !== null);
      const id = "day-so-far";
      stage({ upTo(k) {
        const on = k === null ? "hidden" : "visible";
        sun.setAttribute("visibility", on); clock.setAttribute("visibility", on);
        for (const e of labels) e.setAttribute("visibility", k === null ? "visible" : "hidden");
        cut.setAttribute("width", String(k === null ? w : x(k)));
        if (k === null) return;
        const now = Math.max(5, Math.min(21, Math.floor(k)));
        sun.setAttribute("transform", `translate(${x(k)} ${could.at(x(k))})`);
        clock.setAttribute("x", String(Math.max(110, Math.min(w - 90, x(k)))));
        clock.textContent = t(`${now} h: ${num(d.available[now] / 1e3, 1)} GW disponibles, ${num(d.injected[now] / 1e3, 1)} inyectados`, `${now}:00: ${num(d.available[now] / 1e3, 1)} GW available, ${num(d.injected[now] / 1e3, 1)} injected`);
      } });
      return {
        body: [
          ...yAxis(tk, y, 34, w, (v) => num(v / 1e3, v % 1000 ? 1 : 0)),
          ...[["fade-sun", "--sun"], ["fade-got", "--injected"]].map(([k, c]) => s("linearGradient", { id: k, x1: 0, y1: 0, x2: 0, y2: 1 },
            s("stop", { offset: 0, "stop-color": `var(${c})`, "stop-opacity": 0.75 }), s("stop", { offset: 1, "stop-color": `var(${c})`, "stop-opacity": 0.25 }))),
          s("clipPath", { id }, cut),
          s("g", { "clip-path": `url(#${id})` },
            s("path", { d: area(d.available), fill: "url(#fade-sun)" }),
            s("path", { d: area(d.injected), fill: "var(--surface)" }), s("path", { d: area(d.injected), fill: "url(#fade-got)" }),
            s("path", { class: "line", d: could.d, stroke: "var(--sun)" }), s("path", { class: "line", d: smooth(pts(d.injected)).d, stroke: "var(--injected)" })),
          ...labels, sun, clock,
          ...[6, 9, 12, 15, 18, 21].map((k) => s("text", { class: "tick", x: x(k), y: height - 10, "text-anchor": "middle" }, `${k} h`)),
        ],
        hit: (px) => Math.max(5, Math.min(21, Math.floor(5 + ((px - 34) / (w - 42)) * 17))),
        mark: (i) => ({ x: x(i + 0.5), y: 50, el: s("g", {}, s("line", { class: "cross", x1: x(i + 0.5), x2: x(i + 0.5), y1: 34, y2: y(0) }),
          ...[d.available[i], d.injected[i]].map((v) => s("circle", { class: "dot", cx: x(i + 0.5), cy: y(v), r: 4, fill: "var(--ink)" }))) }),
      };
    },
    tip: (i) => ({ head: hour(i), rows: [
      { color: "var(--sun)", label: t("Disponible estimado", "Estimated available"), value: gw(d.available[i]) },
      { color: "var(--injected)", label: t("Inyectado", "Injected"), value: gw(d.injected[i]) }] }),
    table: { head: [t("Hora", "Hour"), t("Disponible estimado, MW", "Estimated available, MW"), t("Inyectado, MW", "Injected, MW")],
             rows: d.available.map((v, i) => [hour(i), num(v), num(d.injected[i])]) },
  });
}

function dome(o: Overview): HTMLElement {
  const months = Object.keys(o.day), top = Math.max(...months.flatMap((m) => [...o.day[m].available, ...o.day[m].injected]));
  const box = h("div", {}), out = h("output", { for: "month" });
  let stage: Stage | null = null, frame = 0, timer = 0;
  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    clearInterval(timer); timer = 0;
    stage?.upTo(null);
    tour.textContent = t("Recorrer los meses", "Go through the months");
  };
  const show = (i: number) => {
    box.replaceChildren(dayDome(o, months[i], top, (x) => { stage = x; x.upTo(null); }));
    slider.value = String(i); out.textContent = monthName(months[i]); slider.setAttribute("aria-valuetext", monthName(months[i]));
  };
  const slider = h("input", { id: "month", type: "range", min: 0, max: months.length - 1, step: 1, value: months.length - 1, input: () => { stop(); show(+slider.value); } });
  /** One day in four seconds, then the finished picture. */
  function playDay() {
    stop();
    let from = 0;
    const tick = (now: number) => {
      if (!box.isConnected) return;
      from ||= now;
      const k = 5.5 + ((now - from) / 4000) * 16;
      if (k >= 21.5) return stage?.upTo(null);
      stage?.upTo(k);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  const tour = h("button", { click: () => {
    if (timer) return stop();
    stop();
    let i = +slider.value >= months.length - 1 ? 0 : +slider.value + 1;
    show(i);
    tour.textContent = t("Pausar", "Pause");
    timer = window.setInterval(() => { if (!box.isConnected || ++i >= months.length) return stop(); show(i); }, 700);
  } });
  stop();
  show(months.length - 1);
  if (!calm()) requestAnimationFrame(() => requestAnimationFrame(playDay));   // once the chart has its width
  return h("div", { class: "dome" }, box, h("div", { class: "scrub" }, h("label", { for: "month" }, t("Mueva el mes: ", "Move the month: "), out), slider),
    h("div", { class: "play" }, !calm() && h("button", { click: playDay }, t("Ver pasar el día", "Watch the day go by")), months.length > 1 && tour));
}

const CAUSES = [["system", "Sobra energía en todo el sistema", "Surplus in the whole system"], ["line", "Una línea o subestación está al límite", "A line or substation is at its limit"]] as const;
function congestion(o: Overview): Child {
  const c = o.congestion;
  if (!c) return false;
  const Z = c.zero_price, R = c.registry, colors = { system: "var(--system)", line: "var(--line)" };
  const months = o.months, of = (k: "system" | "line", m: string) => (Z.months_gwh[k][m] ?? 0) + (R.months_gwh[k][m] ?? 0);
  const share = (x: typeof Z, name: string) => {
    const line = x.line_share, [a, b] = x.line_share_interval_90;
    return h("div", { class: "share" }, h("p", {}, name),
      h("div", { class: "split", "aria-hidden": "true" }, h("i", { style: `flex:${1 - line};background:${colors.system}` }), h("i", { style: `flex:${line};background:${colors.line}` })),
      h("p", { class: "note" }, t(`${pct(1 - line)} sistema, ${pct(line)} líneas (${range(pct(a), pct(b))})`, `${pct(1 - line)} system, ${pct(line)} lines (${range(pct(a), pct(b))})`)));
  };
  const price = (k: "system" | "line") => Z.causes[k]?.south_price_mean;
  const lines = Object.entries(R.lines_gwh).slice(0, 5), most = lines[0]?.[1] ?? 1;
  const all = months.map((m) => [of("system", m), of("line", m)]);
  const tk = ticks(Math.min(0, ...all.map((v) => v.reduce((a, x) => a + Math.min(x, 0), 0))), Math.max(...all.map((v) => v.reduce((a, x) => a + Math.max(x, 0), 0))));
  return h("section", { id: "causes" }, h("h2", {}, R.line_share < 0.5 && Z.line_share < 0.5 ? t("El motivo que más pesa en las órdenes que limitan es el excedente de energía", "The reason that weighs most in limiting orders is surplus energy") : t("Por qué se limita a las centrales", "Why plants are limited")),
    h("p", { class: "lead" }, t("En cada orden que limita a una central, el Coordinador indica un motivo. Casi todos corresponden a uno de estos dos.", "In every order that limits a plant, the grid operator states a reason. Almost all of them are one of these two.")),
    reasons(o),
    deep(t("motivos por mes, líneas citadas, precios y flujos", "reasons by month, lines named, prices and flows"),
    h("p", {}, t(
      "Cada orden que limita a una central trae un motivo escrito por el Coordinador. Sumamos la brecha estimada de esas horas según ese motivo.",
      "Every order that limits a plant carries a reason stated by the grid operator. This adds up the estimated gap of those hours by that reason.")),
    h("div", { class: "two" },
      h("div", { class: "shares" }, h("ul", { class: "legend" }, CAUSES.map(([k, es, en]) => h("li", {}, h("i", { style: `--c:${colors[k]}` }), t(es, en)))),
        share(R, t("Horas con registro de reducción", "Hours with a registry entry")), share(Z, t("Horas a precio cero, sin registro", "Zero-price hours, no entry")),
        price("line") != null && price("system") != null && h("p", {}, t("El precio en Polpaico, al sur de esas líneas, apunta en la misma dirección. En las horas a precio cero en el norte valía ", "The price at Polpaico, south of those lines, points the same way. In hours at zero price in the north it was "),
          h("strong", {}, `${num(price("line"), 0)} USD/MWh`), t(" cuando el motivo era una línea y ", " when the reason was a line and "), h("strong", {}, `${num(price("system"), 1)} USD/MWh`), t(" cuando sobraba energía.", " when there was a surplus."))),
      h("div", { class: "lines" }, h("h3", {}, t("Líneas y subestaciones citadas, GWh en horas con registro", "Lines and substations named, GWh in hours with an entry")),
        lines.map(([name, v]) => h("div", {}, h("span", {}, name), h("b", {}, num(v)), h("i", { style: `width:${Math.max(1, (v / most) * 100)}%` }))))),
    chart({
      title: t("Brecha bajo una orden que limita, por motivo", "Gap under a limiting order, by reason"),
      note: t(`GWh por mes, con y sin registro, sin el sesgo del modelo. La banda de cada mes es ancha: vea el gráfico siguiente.`, `GWh per month, with and without an entry, net of model bias. The band of each month is wide: see the next chart.`),
      height: 280, count: months.length, legend: CAUSES.map(([k, es, en]) => ({ color: colors[k], label: t(es, en), kind: "bar" as const })),
      draw(w, height) {
        const x0 = 44, y = scale(tk[0], tk.at(-1)!, height - 38, 10), slot = (w - x0) / months.length, bw = Math.min(36, slot * 0.7), every = Math.ceil(26 / slot);
        return {
          body: [...yAxis(tk, y, x0, w, (v) => num(v)),
            ...months.flatMap((_, i) => {
              const x = x0 + slot * (i + 0.5) - bw / 2, [a, b] = all[i], base = a > 0 && b > 0 ? a : 0;
              const lift = base ? 2 : 0;   // gap between the two parts
              return [a ? column(x, bw, y(0), y(a), colors.system) : null, b && Math.abs(y(base + b) - y(base)) > lift ? column(x, bw, y(base) - lift, y(base + b), colors.line) : null];
            }).filter((e) => e !== null),
            ...months.flatMap((m, i) => [
              i % every === 0 ? s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 20, "text-anchor": "middle" }, monthShort(m)) : null,
              i === 0 || m.endsWith("-01") ? s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 5, "text-anchor": "middle" }, m.slice(0, 4)) : null,
            ]).filter((e) => e !== null)],
          hit: (x) => (x < x0 ? -1 : Math.min(months.length - 1, Math.floor((x - x0) / slot))),
          mark: (i) => ({ x: x0 + slot * (i + 0.5), y: 40, el: s("rect", { class: "hover", x: x0 + slot * i, width: slot, y: 10, height: height - 48 }) }),
        };
      },
      tip: (i) => ({ head: monthName(months[i]), rows: CAUSES.map(([k, es, en], j) => ({ color: colors[k], label: t(es, en), value: `${num(all[i][j], 1)} GWh` })) }),
      table: { head: [t("Mes", "Month"), ...CAUSES.map(([, es, en]) => `${t(es, en)}, GWh`)], rows: months.map((m, i) => [monthName(m), ...all[i].map((v) => num(v, 1))]) },
    }),
    o.flows && h("div", { class: "aside" }, h("h3", {}, t("Que se cite una línea no siempre significa que esté llena", "A line being named does not always mean it is full")),
      h("p", {}, t(
        `En ${o.flows.line_days} días de muestra comparamos los medidores de la línea ${o.flows.line} con las órdenes que la citan. De ${num(o.flows.line_hours)} horas, en ${num(o.flows.full_hours)} iba cargada, con unos ${num(o.flows.full_median_mw)} MW en sus dos circuitos. En ${num(o.flows.one_circuit_out_hours)} uno de los dos circuitos marcaba cero y pasaban unos ${num(o.flows.one_circuit_out_median_mw)} MW.`,
        `On ${o.flows.line_days} sample days we compared the meters of the ${o.flows.line} line with the orders that name it. Of ${num(o.flows.line_hours)} hours, in ${num(o.flows.full_hours)} it was loaded, with about ${num(o.flows.full_median_mw)} MW on its two circuits. In ${num(o.flows.one_circuit_out_hours)} one of the two circuits read zero and about ${num(o.flows.one_circuit_out_median_mw)} MW went through.`))),
    h("p", { class: "note" }, t(
      "El motivo es el que declara el Coordinador; aquí no se recalculan los flujos de la red. La brecha es la de este modelo, con sus límites. Los porcentajes llevan un intervalo de 90 %.",
      "The reason is the one stated by the operator; network flows are not recomputed here. The gap is this model's, with its limits. Shares carry a 90 % interval."))));
}

const ZONES: Record<string, [es: string, en: string, regions: string]> = {
  norte_grande: ["Norte Grande", "Far north", "Arica y Parinacota, Tarapacá, Antofagasta"], norte_chico: ["Norte Chico", "Near north", "Atacama, Coquimbo"],
  centro: ["Centro", "Centre", "Valparaíso, Metropolitana, O’Higgins, Maule"], sur: ["Sur", "South", "Ñuble, Biobío, Araucanía, Los Ríos"],
};
function zones(o: Overview): Child {
  const L = o.limits, rows = Object.entries(o.zones);
  const mark = (ok: boolean) => h("span", { class: ok ? "ok" : "no", role: "img", "aria-label": ok ? t("cumple", "met") : t("no cumple", "not met") }, ok ? "✓" : "✕");
  const e = (v: number, lim: number) => h("span", {}, mark(Math.abs(v) <= lim), ` ${num(v, 1)} %`);
  const gap = (g?: { gap_gwh: number; interval_90_gwh: [number, number] }) => (g ? [h("b", {}, num(g.gap_gwh)), ` (${range(num(g.interval_90_gwh[0]), num(g.interval_90_gwh[1]))})`] : "–");
  const north = northShare(o);
  return h("section", { id: "zones" }, h("h2", {}, north > 0.5 ? t(`¿Dónde? El ${pct(north)} de las reducciones anotadas está en el norte`, `Where? ${pct(north)} of the recorded reductions are in the north`) : t("¿Dónde?", "Where?")),
    h("p", { class: "lead" }, t("Energía que el Coordinador anotó como reducida en centrales solares, por zona, de norte a sur.", "Energy the grid operator recorded as curtailed at solar plants, by zone, from north to south.")),
    whereMap(o, ZONES),
    plantDots(ZONES),
    deep(t("error, sesgo y brechas de cada zona, con intervalos", "error, bias and gaps of each zone, with intervals"),
    h("p", {}, t("Un error hacia arriba en una zona puede compensar otro hacia abajo en otra, así que el total no basta. Estos son los mismos cálculos para cada zona, con los mismos límites.",
      "An error upwards in one zone can offset one downwards in another, so the total is not enough. These are the same calculations for each zone, with the same limits.")),
    table(t("Resultados por zona", "Results by zone"), [t("Zona", "Zone"), t("Centrales (GW)", "Plants (GW)"), t("Error medio (MAE)", "Mean error (MAE)"), t("Sesgo", "Bias"), t("Meses dentro del límite", "Months within limits"),
      t("Registro, GWh", "Registry, GWh"), t("Brecha estimada en esas horas, GWh", "Estimated gap in those hours, GWh"), t("Brecha sin registro, GWh", "Gap without entry, GWh"), t("Centrales de control, GWh", "Control plants, GWh")],
      rows.map(([k, z]) => [h("span", {}, h("b", {}, t(ZONES[k][0], ZONES[k][1])), h("small", { class: "under" }, ZONES[k][2])), `${num(z.plants)} (${num(z.capacity_mw / 1e3, 1)})`, e(z.error.mae, L.mae), e(z.error.bias, L.bias),
        h("span", {}, mark(!z.months_outside.length), ` ${z.months - z.months_outside.length} / ${z.months}`), z.registry_hours ? num(z.registry_hours.registry_gwh) : "–",
        gap(z.registry_hours && { gap_gwh: z.registry_hours.physical_gap_bias_corrected_gwh, interval_90_gwh: z.registry_hours.interval_90_gwh }), gap(z.gap.curtailable), gap(z.gap.placebo)])),
    h("p", { class: "note" }, t("Error de la flota de cada zona en horas sin restricción, en % de su capacidad. Entre paréntesis, intervalos de 90 %. Las brechas descuentan el sesgo de su propia zona, por eso no suman exactamente el total.",
      "Error of each zone's fleet in unrestricted hours, % of its capacity. In brackets, 90 % intervals. Gaps are net of their own zone's bias, so they do not add up exactly to the total."))));
}

function orders(r: Overview["orders"]): Child {
  if (!r) return false;
  const z = r.zero_price_without_registry, [a, b] = z.share_interval_90, share = z.share_where_day_ahead_was_not_above_output;
  return h("section", {}, h("h2", {}, t("Qué dicen las órdenes de despacho", "What the dispatch orders say")),
    h("p", {}, t(
      `El Coordinador publica cada instrucción que da a una central, con la potencia ordenada y la que tenía disponible. Este modelo no las usa, así que sirven para contrastarlo. Del total de la brecha sin registro (${num(z.gap_gwh)} GWh), un ${pct(z.share_of_gap_under_limiting_order)} (${range(pct(a), pct(b))}) ocurre mientras una orden vigente limitaba a la central.`,
      `The grid operator publishes every instruction it gives to a plant, with the power ordered and the power available. This model does not use them, so they can check it. Of the whole gap without a registry entry (${num(z.gap_gwh)} GWh), ${pct(z.share_of_gap_under_limiting_order)} (${range(pct(a), pct(b))}) falls while an order in force was limiting the plant.`)),
    h("dl", { class: "figures" },
      figure(t("Ordenado en esas horas", "Ordered in those hours"), gwh(z.ordered_gwh * 1e3), "GWh", null, t("Potencia que la orden permitía.", "Power the order allowed.")),
      figure(t("Inyectado", "Injected"), gwh(z.injected_gwh * 1e3), "GWh", null, t("Lo que las centrales entregaron.", "What the plants delivered.")),
      figure(t("Disponible según la orden", "Available, per the order"), gwh(z.stated_available_gwh * 1e3), "GWh", null,
        t(`Este modelo estima ${gwh(z.physical_gwh * 1e3)} GWh.`, `This model estimates ${gwh(z.physical_gwh * 1e3)} GWh.`))),
    share !== null && h("p", {}, t(
      `¿Por qué el registro anota cero ahí? El registro resta la generación al pronóstico del día anterior. De ${num(z.hours_with_day_ahead_sample)} horas con pronóstico, en un ${pct(share)} este no superaba lo generado, y la resta da cero aunque la central estuviera limitada. En el resto el pronóstico sí superaba lo generado y el registro igual anota cero: no conocemos la razón.`,
      `Why does the registry read zero there? The registry subtracts generation from the day-ahead forecast. Of ${num(z.hours_with_day_ahead_sample)} hours with a forecast, in ${pct(share)} the forecast was not above output, so the subtraction gives zero even though the plant was limited. In the rest the forecast was above output and the registry still reads zero: we do not know why.`)),
    h("p", { class: "note" }, t(
      "La potencia disponible la informa sobre todo la telemetría de cada central y suele ser alta cuando la central opera sin límite, así que no reemplaza al modelo. Una orden puede deberse también a reservas o a la red local.",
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
    h("p", { class: "note" }, t(`Error absoluto medio en % de la capacidad, ${r.plants} centrales, ${r.days.length} días de muestra. No es una comparación pareja: el pronóstico se hace un día antes y el modelo usa la radiación observada por satélite en esa misma hora.`, `Mean absolute error in % of capacity, ${r.plants} plants, ${r.days.length} sample days. It is not an even comparison: the forecast is made a day earlier, while the model uses the irradiance observed by satellite in that same hour.`)));
}

function limits(o: Overview): Child {
  const g = o.gates.gate1, item = (a: string, b: string) => h("li", {}, h("strong", {}, a), " ", b);
  return h("section", { id: "limits" }, h("h2", {}, t("Qué no se puede concluir", "What cannot be concluded")),
    h("ul", { class: "points" },
      item(t("Una brecha a precio cero no demuestra un vertimiento.", "A gap at zero price does not prove curtailment."), t("También puede deberse a una decisión de la central, a un límite local de la red, a pruebas o a una falla corta.", "It may also be due to a decision of the plant, a local network limit, testing or a short fault.")),
      item(t("El dato de una central es menos preciso que el del conjunto.", "The figure for one plant is less accurate than that of the fleet."), t(`El error medio de la flota es de ${num(g.fleet.mae, 1)} % de la capacidad; el de una central típica, ${num(g.median_plant_mae, 1)} %. Revise el error de cada central antes de usar su cifra.`, `The mean fleet error is ${num(g.fleet.mae, 1)} % of capacity; that of a typical plant, ${num(g.median_plant_mae, 1)} %. Check the error of each plant before using its figure.`)),
      item(t("El satélite no ve exactamente lo que recibe el panel.", "The satellite does not see exactly what the panel receives."), t("Bajo nubes estima más sol del que llega. La corrección que aplicamos quita la mayor parte de ese error, no todo.", "Under cloud it reads more sun than arrives. The correction we apply takes out most of that error, not all.")),
      item(t("El registro oficial tampoco es una medición directa.", "The official registry is not a direct measurement either."), t("Es el pronóstico del día anterior menos la generación real, así que hereda el error de ese pronóstico.", "It is the day-ahead forecast minus real generation, so it inherits the error of that forecast."))),
    h("p", {}, h("a", { href: url("metodo") }, t("Metodología y límites en detalle", "Method and limits in detail"))));
}
function openWork(): Child {
  const link = (href: string, a: string, b: string) => h("li", {}, h("a", { href }, a), ". ", b);
  return h("section", { id: "open" }, h("h2", {}, t("Datos, metodología y código abierto", "Open data, method and code")),
    h("p", { class: "lead" }, t("Vertimiento.cl es una investigación independiente, sin afiliación con el Coordinador Eléctrico Nacional. Los datos, la metodología y el código están disponibles para revisar los cálculos, reproducir los resultados y proponer mejoras.",
      "Vertimiento.cl is independent research, not affiliated with the grid operator, the Coordinador Eléctrico Nacional. The data, the method and the code are available to review the calculations, reproduce the results and propose improvements.")),
    h("ul", { class: "points" },
      link(url("datos"), t("Descargas y archivos JSON", "Downloads and JSON files"), t("La serie horaria completa y los archivos que usa este sitio.", "The full hourly series and the files this site uses.")),
      link(REPO, t("Código fuente", "Source code"), t("En GitHub, con los pasos para reconstruir los datos.", "On GitHub, with the steps to rebuild the data.")),
      link(`${REPO}/blob/main/METHOD.md`, t("Metodología de cálculo", "Calculation method"), t("Documento técnico, en inglés.", "Technical document.")),
      link(`${REPO}/blob/main/docs/INVESTIGACION.md`, t("Investigación sobre viento y entorno", "Research on wind and surroundings"), t("Informe completo.", "Full report, in Spanish.")),
      link(`${REPO}/blob/main/docs/HISTORY_PROTOCOL.md`, t("Protocolo de la reconstrucción histórica", "Protocol of the historical reconstruction"), t("Reglas y resultados de 2022 a marzo de 2025, en inglés.", "Rules and results for 2022 to March 2025.")),
      link(`${REPO}/tree/main/mcp`, t("Servidor MCP", "MCP server"), t("Para consultar los datos desde un asistente de IA. Se instala en su equipo.", "To query the data from an AI assistant. It is installed on your computer."))),
    h("p", {}, t("La generación, los precios y el registro de reducciones son datos del Coordinador; la radiación y el clima vienen de Open-Meteo, NSRDB y NASA POWER. La energía disponible, las bandas y las brechas son cálculos de este proyecto. Código con licencia MIT; datos con licencia CC BY 4.0.",
      "Generation, prices and the curtailment registry are data of the grid operator; irradiance and weather come from Open-Meteo, NSRDB and NASA POWER. Available energy, bands and gaps are calculations of this project. Code under the MIT licence; data under CC BY 4.0.")));
}

export async function overviewView(): Promise<Child[]> {
  const [o, past] = await Promise.all([overview(), historyData()]);
  const S = o.same_hours, Z = o.zero_price, C = Z.curtailable, P = Z.placebo;
  const [from, to] = o.period.map((d) => monthName(d.slice(0, 7)));
  const b = (x: { low: number; high: number }, k = 0) => range(gwh(x.low, k), gwh(x.high, k));
  const band = t("banda 5–95 %", "5–95 % band");
  const spans0 = C.low <= 0 && C.high >= 0;
  return [
    h("div", { class: "hero" }, h("div", { class: "intro" }, h("h1", {}, t("¿Cuánta energía solar podían generar las centrales de Chile?", "How much solar energy could Chile's plants have generated?")),
    h("p", { class: "lead" }, t("Una estimación independiente, hora a hora, de la energía solar disponible en cada central, comparada con lo que realmente inyectó a la red y con los registros oficiales de reducciones.", "An independent, hour-by-hour estimate of the solar energy available at each plant, compared with what it actually injected into the grid and with the official records of reductions.")),
      h("div", { class: "glass" }, gateBanner(o), h("dl", { class: "facts" }, [
        [t("Centrales", "Plants"), num(o.plants)], [t("Capacidad", "Capacity"), `${num(Object.values(o.zones).reduce((a, z) => a + z.capacity_mw, 0) / 1e3, 1)} GW`], [t("Período", "Period"), t(`${o.months.length} meses`, `${o.months.length} months`)],
      ].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))))), dome(o)),
    h("section", { id: "why" }, h("h2", {}, t("Tener sol no siempre significa inyectar", "Having sun does not always mean injecting")),
      h("div", { class: "points" },
        h("p", {}, t("Una central solar no siempre inyecta toda la energía que está en condiciones de producir. A veces la limita el sistema eléctrico: hay más energía de la que se consume o las líneas no alcanzan a transportarla. Cuando eso pasa se habla de vertimiento o reducción.",
          "A solar plant does not always inject all the energy it is able to produce. Sometimes the power system limits it: there is more energy than is being used, or the lines cannot carry it. When that happens it is called curtailment.")),
        h("p", {}, t(`¿Cuánta energía estaba disponible en esas horas? Lo estimamos para ${o.plants} centrales a partir de la radiación solar y de las características de cada instalación. Después lo comparamos con la generación real y con las reducciones que anota el Coordinador Eléctrico Nacional.`,
          `How much energy was available in those hours? We estimate it for ${o.plants} plants from solar irradiance and the features of each installation. We then compare it with real generation and with the reductions recorded by the grid operator, the Coordinador Eléctrico Nacional.`)),
        h("p", {}, t("A la energía disponible estimada menos la inyectada la llamamos brecha. Una brecha no es necesariamente un vertimiento: también puede venir de fallas, de decisiones de la central o de errores del modelo. Por eso cada cifra lleva su banda de incertidumbre y publicamos las pruebas que indican cuánto se le puede creer.",
          "We call estimated available energy minus injected energy the gap. A gap is not necessarily curtailment: it can also come from faults, from decisions of the plant or from model error. That is why every figure carries its uncertainty band, and why we publish the tests that tell how far to trust it.")))),
    outOf100(o),
    h("section", { id: "figures" }, h("h2", {}, t("¿Qué muestran los datos?", "What do the data show?")),
      h("p", { class: "lead" }, t(`Cruzamos cuatro fuentes: la energía disponible que estima el modelo, la que inyectó cada central, las reducciones anotadas en el registro oficial y los resultados de centrales de control. Período: ${from} a ${to}. Un GWh es un millón de kWh.`,
        `We cross four sources: the available energy the model estimates, what each plant injected, the reductions recorded in the official registry and the results of control plants. Period: ${from} to ${to}. One GWh is a million kWh.`)),
      measuresAgree(o) && h("p", {}, t("En las horas con registro, el total estimado y el oficial son parecidos. Eso no demuestra que sean exactos: el registro también depende de un pronóstico.", "In hours with a registry entry, the estimated and the official totals are close. That does not prove they are accurate: the registry depends on a forecast too.")),
      twoMeasures(o),
      h("div", { class: "aside" }, h("h3", {}, t("Cómo leer estas cifras", "How to read these figures")), h("ul", { class: "points" },
        h("li", {}, t("Las brechas ya descuentan el sesgo que el modelo muestra en horas normales, es decir, sin restricciones.", "Gaps are already net of the bias the model shows in normal hours, that is, without restrictions.")),
        h("li", {}, t("Las bandas de los totales son intervalos de incertidumbre de 90 %, calculados al remuestrear semanas.", "The bands of the totals are 90 % uncertainty intervals, computed by resampling weeks.")),
        h("li", {}, t("Esos intervalos no capturan necesariamente un error sistemático. El mayor riesgo está en los mediodías de verano, donde casi no hay horas normales con que comprobar el modelo.", "Those intervals do not necessarily capture a systematic error. The main risk is at summer middays, when there are almost no normal hours to check the model against.")))),
      deep(t("cifras con sus bandas y evolución mensual", "figures with their bands, and month by month"),
      h("dl", { class: "figures main" },
        figure(t("Reducciones anotadas oficialmente", "Officially recorded reductions"), gwh(S.registry), "GWh", null,
          t(`En ${S.plants} centrales comparables.`, `At ${S.plants} comparable plants.`)),
        figure(t("Diferencia estimada entre disponible e inyectada", "Estimated difference between available and injected"), gwh(S.gap), "GWh", b(S),
          t("En esas mismas horas. Es la brecha estimada, sin el sesgo del modelo.", "In those same hours. This is the estimated gap, net of model bias."))),
      h("dl", { class: "figures" },
        figure(t("Diferencia en horas de precio cero sin reducción registrada", "Difference in zero-price hours with no recorded reduction"), gwh(C.gap), "GWh", b(C),
          [t(`En ${C.plants} centrales que sí figuran en el registro.`, `In ${C.plants} plants that do appear in the registry.`), " ",
            spans0 && t("La banda incluye el cero.", "The band includes zero.")]),
        figure(t("Comparación con centrales de control", "Comparison with control plants"), gwh(P.gap), "GWh", b(P),
          [t(`La misma cuenta en ${P.plants} centrales que no están en el registro. Lo esperado es cerca de cero.`, `The same calculation at ${P.plants} plants that are not in the registry. Close to zero is expected.`), " ",
            P.low > 0 || P.high < 0 ? t("El intervalo no incluye el cero: queda error del modelo, que se ve por zona más abajo.", "The interval does not include zero: some model error remains, shown by zone below.") : false, " ", capped(o)]),
        figure(t("Energía total inyectada", "Total energy injected"), gwh(o.injected), "GWh", null,
          t(`${o.plants} centrales, todas las horas.`, `${o.plants} plants, all hours.`))),
    h("div", { class: "charts" },
      monthlyBars({
        title: t("Reducciones anotadas y brecha estimada, por mes", "Recorded reductions and estimated gap, by month"),
        note: t(`GWh, en las horas con registro de ${S.plants} centrales comparables. La banda mensual suma los límites de cada hora y es más ancha que un intervalo de 90 %.`, `GWh, in hours with a registry entry, ${S.plants} comparable plants. The monthly band adds up hourly limits and is wider than a 90 % interval.`),
        months: Object.keys(S.months), unit: "GWh", fmt: (v) => num(v), name: monthName, short: monthShort, band,
        series: [{ label: t("Reducciones anotadas", "Recorded reductions"), color: "var(--registry)", value: (m) => S.months[m].registry / 1e3 },
                 { label: t("Brecha estimada", "Estimated gap"), color: "var(--available)", value: (m) => S.months[m].gap / 1e3,
                   band: (m) => [S.months[m].low / 1e3, S.months[m].high / 1e3] }],
      }),
      monthlyBars({
        title: t("Brecha a precio cero sin reducción registrada, por mes", "Gap at zero price with no recorded reduction, by month"),
        note: t("GWh, en horas de precio cero sin registro, corregida por el sesgo del modelo en horas normales. La banda mensual suma los límites de cada hora.",
                "GWh, in zero-price hours without a registry entry, corrected by the model's bias in normal hours. The monthly band adds up hourly limits."),
        months: Object.keys(C.months), unit: "GWh", fmt: (v) => num(v, Math.abs(v) < 10 && v % 1 ? 1 : 0), name: monthName, short: monthShort, band,
        series: [{ label: t("Centrales con registro", "Plants in the registry"), color: "var(--available)", value: (m) => C.months[m].gap / 1e3,
                   band: (m) => [C.months[m].low / 1e3, C.months[m].high / 1e3] },
                 { label: t("Centrales de control", "Control plants"), color: "var(--muted)", value: (m) => (P.months[m]?.gap ?? 0) / 1e3,
                   band: (m) => [(P.months[m]?.low ?? 0) / 1e3, (P.months[m]?.high ?? 0) / 1e3] }],
      })))),
    whenMap(o),
    congestion(o),
    zones(o),
    history(past),
    h("section", { id: "gates" }, h("h2", {}, t("No basta con estimar. También hay que comprobar.", "Estimating is not enough. It also has to be checked.")),
      h("p", { class: "lead" }, gatesIntro()), h("p", {}, gatesChanged()),
      trust(o),
      deep(t("criterios, límites y qué quedó fuera", "criteria, limits and what was left out"),
      h("p", {}, t("Los límites están declarados en el código y son los mismos para toda la serie. Las pruebas que fallan se publican igual que las que pasan.", "The limits are declared in the code and are the same for the whole series. Tests that fail are published just like those that pass.")),
      gates(o),
      h("p", { class: "note" }, t(
        `Fuera del cálculo quedaron ${num(o.excluded_hours.outage ?? 0)} horas-planta sin inyección en todo el día y ${num(o.excluded_hours.reduced ?? 0)} con la central parcialmente disponible. ${pct(o.storage_plants / o.plants)} de las centrales tienen baterías y no entran en las brechas; tampoco ${o.understated_plants} que casi siempre están limitadas y nunca mostraron su capacidad completa. El resto son las comparables.`,
        `Left out: ${num(o.excluded_hours.outage ?? 0)} plant-hours with no output all day and ${num(o.excluded_hours.reduced ?? 0)} with the plant partly available. ${pct(o.storage_plants / o.plants)} of the plants have storage and are not part of the gaps; nor are ${o.understated_plants} that are limited almost always and never showed their full capacity. The rest are the comparable ones.`)))),
    limits(o),
    (o.orders || o.reference) && h("section", { id: "more" }, h("h2", {}, t("Otros contrastes", "Other checks")),
      deep(t("órdenes de despacho y pronóstico oficial, dos contrastes externos", "dispatch orders and official forecast, two outside checks"), orders(o.orders), reference(o.reference))),
    openWork(),
  ];
}
