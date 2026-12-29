import { chart, column, monthlyBars, scale, smooth, table, ticks, yAxis } from "./chart";
import { gwh, h, monthName, monthShort, num, pct, range, s, t, type Child } from "./dom";
import { calm, deep } from "./depth";
import { measuresAgree, northShare, outOf100, reasons, trust, twoMeasures, whenMap, whereMap } from "./simple";
import { plantDots } from "./sky";
import { history } from "./history";
import { historyData, overview, type Contrast, type Overview } from "./data";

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
  const [cl] = d.curtailable.interval_90, [pl, ph] = d.placebo.interval_90, [hl, hh] = d.placebo_held_out.interval_90;
  const apart = Object.entries(d.placebo_by_zone).filter(([, x]) => x.interval_90[0] > 0 || x.interval_90[1] < 0).map(([k, x]) => `${t(ZONES[k][0], ZONES[k][1])} ${ci(x)}`).join("; ");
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
      ], t(`Se compara techo con techo: el percentil 95 de lo generado y el mismo percentil del modelo. La versión 1 comparaba ese techo con el valor central del modelo; así, el error es ${num(b.against_central_estimate.mae, 1)} %.`,
           `Like is compared with like: the 95th percentile of output and the same percentile of the model. Version 1 compared that ceiling with the model's central value; that way the error is ${num(b.against_central_estimate.mae, 1)} %.`)),
    gate(3, t("Reproduce el total oficial", "Reproduces the official total"),
      t("En las horas que sí tienen registro, ¿la suma física se parece a la oficial? Detecta errores de unidades; no prueba exactitud, porque el registro hereda el error de su propio pronóstico.",
        "In hours that do have a registry entry, is the physical sum close to the official one? Catches unit errors; it does not prove accuracy, because the registry inherits the error of its own forecast."), c.pass, [
        [t("Física / registro", "Physical / registry"), num(c.ratio, 3), `${num(1 - L.gate3, 2)} – ${num(1 + L.gate3, 2)}`, Math.abs(c.ratio - 1) <= L.gate3],
      ], t(`${num(c.physical_gwh, 1)} GWh contra ${num(c.registry_gwh, 1)} GWh en ${c.plants} plantas comparables, sin descontar el sesgo del modelo; la cifra de arriba sí lo descuenta. Mes a mes, ${c.months_outside_tolerance} de ${Object.keys(c.months).length} quedan fuera del 15 %.`,
           `${num(c.physical_gwh, 1)} GWh against ${num(c.registry_gwh, 1)} GWh in ${c.plants} comparable plants, not corrected for model bias; the figure at the top is. Month by month, ${c.months_outside_tolerance} of ${Object.keys(c.months).length} are outside 15 %.`)),
    gate(4, t("La brecha sin registro no es error del modelo", "The unregistered gap is not model error"),
      t("Las plantas pequeñas que no reciben órdenes de reducción sirven de control: usan el mismo modelo, así que no deberían mostrar brecha. Brecha en % de la capacidad, con intervalo de 90 %.",
        "Small plants that receive no curtailment orders are the control group: same model, so they should show no gap. Gap in % of capacity, with a 90 % interval."), d.pass, [
        [t("Plantas con registro", "Plants in the registry"), ci(d.curtailable), t("mayor que 0", "above 0"), cl > 0],
        [t("Plantas de control", "Control plants"), ci(d.placebo), t("incluye el 0", "includes 0"), pl <= 0 && 0 <= ph],
        [t("Mitad que no se usó para corregir las nubes", "Half not used to correct for cloud"), ci(d.placebo_held_out), t("incluye el 0", "includes 0"), hl <= 0 && 0 <= hh],
        [t("Intervalos separados", "Intervals apart"), cl > Math.max(ph, hh) ? t("sí", "yes") : t("se traslapan", "they overlap"), t("sí", "yes"), cl > Math.max(ph, hh)],
        [t("Explica más el sistema (precio) que el modelo (nubes, sol, temperatura)", "The system (price) explains more than the model (cloud, sun, temperature)"),
          t(`R² +${num(d.r2_added_by_system, 3)} contra +${num(d.r2_added_by_model, 3)}`, `R² +${num(d.r2_added_by_system, 3)} against +${num(d.r2_added_by_model, 3)}`),
          t("sí", "yes"), d.r2_added_by_system > d.r2_added_by_model],
      ], apart ? t(`Vale para el país. Por separado, las plantas de control de algunas zonas no incluyen el cero: ${apart}.`,
        `It holds for the country. On their own, the control plants of some zones do not include zero: ${apart}.`) : undefined));
}

/** Mean day of one month: the dome is what the sun allowed, the solid part what was delivered. One scale for every month. */
interface Stage { upTo: (hour: number | null) => void }
function dayDome(o: Overview, m: string, top: number, stage: (x: Stage) => void) {
  const d = o.day[m], gw = (v: number) => `${num(v / 1e3, 2)} GW`, hour = (i: number) => `${i}:00–${i + 1}:00`;
  const sum = (c: number[]) => c.reduce((a, v) => a + v, 0) / 1e3;
  const gap = sum(d.available) - sum(d.injected);
  return chart({
    title: t(`Un día medio de ${monthName(m)}, en GW: ${o.zero_price.curtailable.plants} plantas del registro`, `An average day in ${monthName(m)}, in GW: ${o.zero_price.curtailable.plants} plants in the registry`),
    note: t(`${num(sum(d.available), 1)} GWh disponibles y ${num(sum(d.injected), 1)} inyectados. Diferencia: ${num(gap, 1)} GWh (banda: ${range(num(d.low / 1e3, 1), num(d.high / 1e3, 1))}).`,
      `${num(sum(d.available), 1)} GWh available and ${num(sum(d.injected), 1)} injected. Difference: ${num(gap, 1)} GWh (band: ${range(num(d.low / 1e3, 1), num(d.high / 1e3, 1))}).`),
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
        mid > 30 ? s("text", { class: "direct on-sun", x: x(peak + 0.5), y: y((d.available[peak] + d.injected[peak]) / 2), dy: "0.32em", "text-anchor": "middle" }, t("No llegó a la red", "Did not reach the grid")) : null,
        s("text", { class: "direct on-deep", x: x(13), y: y(0) - 16, "text-anchor": "middle" }, t("Llegó a la red", "Reached the grid"))].filter((e) => e !== null);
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
        clock.textContent = t(`${now} h: el sol da ${num(d.available[now] / 1e3, 1)} GW, llegan ${num(d.injected[now] / 1e3, 1)}`, `${now}:00: sun gives ${num(d.available[now] / 1e3, 1)} GW, ${num(d.injected[now] / 1e3, 1)} arrive`);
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
    cancelAnimationFrame(frame); clearInterval(timer); timer = 0;
    stage?.upTo(null);
    tour.textContent = t("Recorrer los meses", "Go through the months");
  };
  const show = (i: number) => {
    box.replaceChildren(dayDome(o, months[i], top, (x) => { stage = x; x.upTo(null); }));
    slider.value = String(i); out.value = monthName(months[i]); slider.setAttribute("aria-valuetext", monthName(months[i]));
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
  return h("section", { id: "causes" }, h("h2", {}, R.line_share < 0.5 && Z.line_share < 0.5 ? t("Cuando se limita a una planta, suele ser porque sobra energía", "When a plant is limited, it is mostly because of surplus energy") : t("Por qué se limita a las plantas", "Why plants are limited")),
    h("p", { class: "lead" }, t("Cada vez que se limita a una planta, el Coordinador escribe el motivo. Casi todos caben en dos.",
      "Every time a plant is limited, the grid operator writes down why. Almost all the reasons fit in two.")),
    reasons(o),
    deep(t("motivos por mes, líneas citadas, precios y flujos", "reasons by month, lines named, prices and flows"),
    h("p", {}, t(
      "Cada orden que limita a una planta trae un motivo escrito por el Coordinador. Sumamos la brecha física de esas horas según ese motivo.",
      "Every order that limits a plant carries a reason stated by the grid operator. This adds up the physical gap of those hours by that reason.")),
    h("div", { class: "two" },
      h("div", { class: "shares" }, h("ul", { class: "legend" }, CAUSES.map(([k, es, en]) => h("li", {}, h("i", { style: `--c:${colors[k]}` }), t(es, en)))),
        share(R, t("Horas con registro de reducción", "Hours with a registry entry")), share(Z, t("Horas a precio cero, sin registro", "Zero-price hours, no entry")),
        price("line") != null && price("system") != null && h("p", {}, t("El precio en Polpaico, al sur de esas líneas, lo confirma por otra vía. En las horas a precio cero en el norte valía ", "The price at Polpaico, south of those lines, confirms it from another source. In hours at zero price in the north it was "),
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
  return h("section", { id: "zones" }, h("h2", {}, north > 0.5 ? t(`¿Dónde? El ${pct(north)} de lo anotado está en el norte`, `Where? ${pct(north)} of what was recorded is in the north`) : t("¿Dónde?", "Where?")),
    h("p", { class: "lead" }, t("Energía que el Coordinador anotó como reducida en plantas solares, por zona, de norte a sur.", "Energy the grid operator recorded as curtailed at solar plants, by zone, from north to south.")),
    whereMap(o, ZONES),
    plantDots(ZONES),
    deep(t("error, sesgo y brechas de cada zona, con intervalos", "error, bias and gaps of each zone, with intervals"),
    h("p", {}, t("Un error hacia arriba en una zona puede compensar otro hacia abajo en otra, así que el total no basta. Estos son los mismos cálculos para cada zona, con los mismos límites.",
      "An error upwards in one zone can offset one downwards in another, so the total is not enough. These are the same calculations for each zone, with the same limits.")),
    table(t("Resultados por zona", "Results by zone"), [t("Zona", "Zone"), t("Plantas (GW)", "Plants (GW)"), t("Error medio (MAE)", "Mean error (MAE)"), t("Sesgo", "Bias"), t("Meses dentro del límite", "Months within limits"),
      t("Registro, GWh", "Registry, GWh"), t("Brecha física en esas horas, GWh", "Physical gap in those hours, GWh"), t("Brecha sin registro, GWh", "Gap without entry, GWh"), t("Plantas de control, GWh", "Control plants, GWh")],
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
  const [o, past] = await Promise.all([overview(), historyData()]);
  const S = o.same_hours, Z = o.zero_price, C = Z.curtailable, P = Z.placebo;
  const [from, to] = o.period.map((d) => monthName(d.slice(0, 7)));
  const b = (x: { low: number; high: number }, k = 0) => range(gwh(x.low, k), gwh(x.high, k));
  const band = t("banda 5–95 %", "5–95 % band");
  const spans0 = C.low <= 0 && C.high >= 0;
  return [
    h("div", { class: "hero" }, h("div", { class: "intro" }, h("h1", {}, t("¿Cuánta energía solar pudo entregar Chile?", "How much solar energy could Chile have delivered?")),
    h("p", { class: "lead" }, t(
      `Hay días en que el sol alcanza para generar más electricidad de la que llega a la red. Calculamos esa diferencia hora por hora en ${o.plants} plantas solares, con física y datos satelitales, y la comparamos con el registro oficial. Es una brecha de medición: no dice nada sobre intenciones.`,
      `Some days there is enough sun to generate more electricity than reaches the grid. We work out that difference hour by hour at ${o.plants} solar plants, with physics and satellite data, and compare it with the official registry. It is a measurement gap and says nothing about intent.`)),
      h("div", { class: "glass" }, gateBanner(o), h("dl", { class: "facts" }, [
        [t("Plantas", "Plants"), num(o.plants)], [t("Capacidad", "Capacity"), `${num(Object.values(o.zones).reduce((a, z) => a + z.capacity_mw, 0) / 1e3, 1)} GW`], [t("Período", "Period"), t(`${o.months.length} meses`, `${o.months.length} months`)],
      ].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))))), dome(o)),
    outOf100(o),
    h("section", { id: "figures" }, h("h2", {}, measuresAgree(o) ? t("Dos formas de medir dan casi lo mismo", "Two ways of measuring give almost the same") : t("Dos formas de medir lo mismo", "Two ways of measuring the same thing")),
      h("p", { class: "lead" }, t(`Energía que no se entregó entre ${from} y ${to}. Un GWh es un millón de kWh, la unidad de la cuenta de la luz.`, `Energy not delivered from ${from} to ${to}. One GWh is a million kWh, the unit on a power bill.`)),
      twoMeasures(o),
      deep(t("cifras con sus bandas y evolución mensual", "figures with their bands, and month by month"),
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
          [t(`${P.plants} plantas que no están en el registro. Lo esperado es cerca de cero.`, `${P.plants} plants that are not in the registry. Close to zero is expected.`), " ",
            P.low > 0 || P.high < 0 ? t("No lo es: ahí queda error del modelo, que se ve por zona más abajo.", "It is not: some model error remains there, shown by zone below.") : false]),
        figure(t("Inyectado en total", "Injected in total"), gwh(o.injected), "GWh", null,
          t(`${o.plants} plantas, todas las horas.`, `${o.plants} plants, all hours.`))),
      h("p", { class: "note" }, t(
        "Las brechas descuentan el sesgo que el modelo muestra en horas normales. La banda de estas cifras es un intervalo de 90 % obtenido al remuestrear semanas. No cubre un error sistemático en los mediodías de verano, donde casi no hay horas normales con que comprobar el modelo.",
        "Gaps are net of the bias the model shows in normal hours. The band of these figures is a 90 % interval from resampling weeks. It does not cover a systematic error at summer middays, when there are almost no normal hours to check the model against.")),
    h("div", { class: "charts" },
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
      })))),
    whenMap(o),
    congestion(o),
    zones(o),
    history(past),
    h("section", { id: "gates" }, h("h2", {}, t("¿Se puede confiar en este cálculo? Cuatro pruebas", "Can this calculation be trusted? Four gates")),
      h("p", { class: "lead" }, t("Nos pusimos cuatro exámenes, con límites que no se mueven según el resultado. Publicamos también los que no pasamos.", "We set four exams, with limits that do not move with the results. The ones we fail are published too.")),
      trust(o),
      deep(t("criterios, límites y qué quedó fuera", "criteria, limits and what was left out"),
      h("p", {}, t("Los límites están declarados en el código y no se ajustan al resultado. Las que fallan se publican igual que las que pasan.",
                   "The limits are declared in the code and are not adjusted to the outcome. Those that fail are published just like those that pass.")),
      gates(o),
      h("p", { class: "note" }, t(
        `Fuera del cálculo quedaron ${num(o.excluded_hours.outage ?? 0)} horas-planta sin inyección en todo el día y ${num(o.excluded_hours.reduced ?? 0)} con la planta parcialmente disponible. ${pct(o.storage_plants / o.plants)} de las plantas tienen baterías y no entran en las brechas; tampoco ${o.understated_plants} que casi siempre están limitadas y nunca mostraron su capacidad completa. El resto son las comparables.`,
        `Left out: ${num(o.excluded_hours.outage ?? 0)} plant-hours with no output all day and ${num(o.excluded_hours.reduced ?? 0)} with the plant partly available. ${pct(o.storage_plants / o.plants)} of the plants have storage and are not part of the gaps; nor are ${o.understated_plants} that are limited almost always and never showed their full capacity. The rest are the comparable ones.`)))),
    (o.orders || o.reference) && h("section", { id: "more" }, h("h2", {}, t("Para quien quiera revisar más", "For those who want to check further")),
      deep(t("órdenes de despacho y pronóstico oficial, dos contrastes externos", "dispatch orders and official forecast, two outside checks"), orders(o.orders), reference(o.reference))),
  ];
}
