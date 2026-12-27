import { chart, linePath, scale, table, ticks, yAxis } from "./chart";
import { busbar, h, monthName, monthShort, num, pct, range, s, t, type Child } from "./dom";
import { siting, type Busbar } from "./data";

const bins = [0.001, 0.2, 0.4, 0.6, 0.8];
const shade = (v: number) => `var(--seq${bins.filter((b) => v >= b).length})`;

function heatmap(b: Busbar) {
  const months = Object.keys(b.heat!), cell = (i: number) => b.heat![months[Math.floor(i / 24)]][i % 24];
  const hour = (k: number) => `${k}:00–${k + 1}:00`, H = 24 * 15 + 34;
  return chart({
    title: t("Cuándo cuesta casi cero", "When it costs almost nothing"),
    note: t("Parte de los días de cada mes en que esa hora tuvo precio de hasta 1 USD/MWh.", "Share of days in each month when that hour was priced at up to 1 USD/MWh."),
    height: H, count: months.length * 24, step: 24, start: 12,
    draw(w) {
      const x0 = 44, cw = (w - x0) / months.length, ch = 15, every = Math.ceil(26 / cw), gap = cw > 12 ? 2 : 1;
      return {
        body: [
          ...months.flatMap((_, m) => Array.from({ length: 24 }, (_, k) => {
            const v = cell(m * 24 + k);
            return v == null ? null : s("rect", { x: x0 + m * cw, y: k * ch, width: cw - gap, height: ch - gap, rx: 2, fill: shade(v) });
          })).filter((e) => e !== null),
          ...[0, 4, 8, 12, 16, 20].map((k) => s("text", { class: "tick", x: x0 - 6, y: k * ch + ch / 2, dy: "0.32em", "text-anchor": "end" }, `${k} h`)),
          ...months.flatMap((m, i) => [
            i % every === 0 ? s("text", { class: "tick", x: x0 + (i + 0.5) * cw, y: H - 20, "text-anchor": "middle" }, monthShort(m)) : null,
            m.endsWith("-01") || (i === 0 && !(cw < 36 && months[1]?.endsWith("-01"))) ? s("text", { class: "tick", x: x0 + (i + 0.5) * cw, y: H - 5, "text-anchor": "middle" }, m.slice(0, 4)) : null,
          ]).filter((e) => e !== null),
        ],
        hit: (x, y) => (x < x0 || y >= 24 * ch || y < 0 ? -1 : Math.min(months.length - 1, Math.floor((x - x0) / cw)) * 24 + Math.floor(y / ch)),
        mark: (i) => {
          const x = x0 + Math.floor(i / 24) * cw, y = (i % 24) * ch;
          return { x: x + cw / 2, y, el: s("rect", { class: "outline", x, y, width: cw - gap, height: ch - gap, rx: 2 }) };
        },
      };
    },
    tip: (i) => ({ head: `${monthName(months[Math.floor(i / 24)])}, ${hour(i % 24)}`,
      rows: [{ label: t("Días a precio casi cero", "Days at almost zero price"), value: cell(i) == null ? "–" : pct(cell(i)!) }] }),
    footer: h("ul", { class: "ramp" }, [t("Nunca", "Never"), "< 20 %", "20–40 %", "40–60 %", "60–80 %", "≥ 80 %"].map((x, i) =>
      h("li", {}, h("i", { style: `background:var(--seq${i})` }), x))),
    table: { head: [t("Hora", "Hour"), ...months.map(monthName)],
             rows: Array.from({ length: 24 }, (_, k) => [hour(k), ...months.map((_, m) => { const v = cell(m * 24 + k); return v == null ? "–" : pct(v); })]) },
  });
}

function costCurve(b: Busbar, n: number) {
  const keys = Object.keys(b.cost).map(Number).sort((a, c) => a - c), v = keys.map((k) => b.cost[k]);
  return chart({
    title: t("Costo según las horas de operación", "Cost by hours of operation"),
    note: t("USD/MWh promedio si la carga usa cada día las horas más baratas.", "Average USD/MWh if the load runs in the cheapest hours of every day."),
    height: 260, count: keys.length,
    draw(w, height) {
      const x0 = 44, tk = ticks(0, Math.max(...v)), y = scale(0, tk.at(-1)!, height - 36, 14), x = scale(1, 24, x0 + 10, w - 14), at = keys.indexOf(n);
      return {
        body: [...yAxis(tk, y, x0, w, (q) => num(q)),
          s("path", { class: "line", d: linePath(keys.map((k, i) => [x(k), y(v[i])] as const)), stroke: "var(--available)" }),
          ...(at < 0 ? [] : [s("circle", { class: "dot", cx: x(n), cy: y(v[at]), r: 5, fill: "var(--available)" }),
            s("text", { class: "direct", x: x(n), y: y(v[at]) - 12, "text-anchor": n < 4 ? "start" : n > 20 ? "end" : "middle" }, `${num(v[at], 1)}`)]),
          ...[1, 6, 12, 18, 24].map((k) => s("text", { class: "tick", x: x(k), y: height - 16, "text-anchor": "middle" }, `${k} h`))],
        hit: (px) => keys.reduce((best, k, i) => (Math.abs(x(k) - px) < Math.abs(x(keys[best]) - px) ? i : best), 0),
        mark: (i) => ({ x: x(keys[i]), y: 40, el: s("g", {}, s("line", { class: "cross", x1: x(keys[i]), x2: x(keys[i]), y1: 14, y2: height - 36 }),
          s("circle", { class: "dot", cx: x(keys[i]), cy: y(v[i]), r: 4, fill: "var(--available)" })) }),
      };
    },
    tip: (i) => ({ head: t(`${keys[i]} horas al día`, `${keys[i]} hours a day`), rows: [{ color: "var(--available)", label: t("Costo medio", "Mean cost"), value: `${num(v[i], 2)} USD/MWh` }] }),
    table: { head: [t("Horas al día", "Hours a day"), "USD/MWh"], rows: keys.map((k, i) => [String(k), num(v[i], 2)]) },
  });
}

export async function sitingView(asked?: string): Promise<Child[]> {
  const rows = await siting();
  if (!rows.length) return [h("h1", {}, t("Dónde y cuándo", "Where and when")), h("p", { class: "empty" }, t("Aún no hay precios por barra.", "No busbar prices yet."))];
  const full = Math.max(...rows.map((b) => b.days)), complete = (b: Busbar) => b.days >= 0.98 * full;
  const hours = Object.keys(rows[0].cost).map(Number).sort((a, b) => a - b);
  let n = hours.includes(8) ? 8 : hours[0], mw = 10, all = false, by: "cost" | "free" = "cost";
  const cost = (b: Busbar) => b.cost[n], best = () => rank()[0];
  const rank = () => [...rows].sort((a, b) => +complete(b) - +complete(a) || (by === "cost" ? cost(a) - cost(b) : b.free - a.free));
  let chosen = rows.find((b) => b.id === asked) ?? best();
  if (!complete(chosen)) all = true;

  const ranking = h("div", { class: "ranking" }), detail = h("div", { class: "slot" });
  const note = h("p", { class: "note" });
  function drawRanking() {
    const list = rank(), max = Math.max(...list.map(by === "cost" ? cost : (b) => b.free));
    const tied = list.filter((b) => complete(b) && cost(b) - Math.min(...list.filter(complete).map(cost)) <= 0.5).length;
    note.textContent = [
      tied > 1 && t(`${tied} barras cuestan casi lo mismo (menos de 0,5 USD/MWh de diferencia con la más barata): entre ellas el orden dice poco.`,
        `${tied} busbars cost almost the same (within 0.5 USD/MWh of the cheapest): among them the order says little.`),
      list.some((b) => !complete(b)) && t("Las barras con días faltantes van al final, porque sus promedios no son comparables.", "Busbars with missing days go last, because their averages are not comparable."),
    ].filter(Boolean).join(" ");
    ranking.replaceChildren(
      table(t("Ranking de barras", "Busbar ranking"),
        [t("Barra", "Busbar"), t(`Costo ${n} h/día, USD/MWh`, `Cost ${n} h/day, USD/MWh`), t("Horas al año casi a cero", "Hours a year near zero"), t("Precio medio, USD/MWh", "Mean price, USD/MWh"), t("Plantas estudiadas", "Studied plants")],
        (all ? list : list.slice(0, 12)).map((b) => {
          const bar = (v: number, text: string, on: boolean) => h("span", { class: "cell" }, on && h("span", { class: "track" }, h("i", { style: `width:${(v / max) * 100}%` })), text);
          return [h("button", { class: "link", "aria-pressed": String(b === chosen), click: () => pick(b) }, busbar(b.id), !complete(b) && h("small", {}, t(` solo ${b.days} días`, ` only ${b.days} days`))),
            bar(cost(b), num(cost(b), 1), by === "cost"), bar(b.free, num(b.free), by === "free"), num(b.mean, 1), num(b.plants)];
        })),
      list.length > 12 ? h("button", { click: () => { all = !all; drawRanking(); } }, all ? t("Mostrar solo las 12 primeras", "Show only the first 12") : t(`Mostrar las ${list.length} barras`, `Show all ${list.length} busbars`)) : "");
  }
  function drawDetail() {
    const b = chosen, year = n * 365 * mw, c = cost(b);
    detail.replaceChildren(h("h2", {}, busbar(b.id)),
      h("dl", { class: "figures" },
        h("div", { class: "figure" }, h("dt", {}, t(`Energía para ${num(mw, mw % 1 ? 1 : 0)} MW, ${n} h al día`, `Energy for ${num(mw, mw % 1 ? 1 : 0)} MW, ${n} h a day`)),
          h("dd", {}, h("span", { class: "value" }, num(c, 1), " ", h("small", {}, "USD/MWh")),
            h("span", { class: "detail" }, t(`Unos ${num((year * c) / 1e3)} mil USD al año por ${num(year / 1e3, 1)} GWh. Funcionando las 24 horas: ${num(b.cost[24], 1)} USD/MWh.`,
              `About ${num((year * c) / 1e3)} thousand USD a year for ${num(year / 1e3, 1)} GWh. Running all 24 hours: ${num(b.cost[24], 1)} USD/MWh.`)))),
        h("div", { class: "figure" }, h("dt", {}, t("Horas al año a casi cero", "Hours a year near zero")),
          h("dd", {}, h("span", { class: "value" }, num(b.free)), h("span", { class: "detail" }, t(`Precio de hasta 1 USD/MWh. Racha típica de ${num(b.stretch)} horas seguidas; ${pct(b.days4)} de los días tienen 4 o más.`,
            `Priced at up to 1 USD/MWh. Typical run of ${num(b.stretch)} hours in a row; ${pct(b.days4)} of days have 4 or more.`)))),
        b.cost_8h_yesterday != null && h("div", { class: "figure" }, h("dt", {}, t("8 h al día, sin conocer el precio", "8 h a day, without knowing the price")),
          h("dd", {}, h("span", { class: "value" }, num(b.cost_8h_yesterday, 1), " ", h("small", {}, "USD/MWh")),
            h("span", { class: "detail" }, t(`Repitiendo las 8 horas más baratas de ayer. Con previsión perfecta: ${num(b.cost[8], 1)} USD/MWh.`,
              `Repeating yesterday's 8 cheapest hours. With perfect foresight: ${num(b.cost[8], 1)} USD/MWh.`))))),
      h("p", { class: "note" }, t(`${num(b.days)} días con precio, ${range(monthName(b.from), monthName(b.to))}.`, `${num(b.days)} days with prices, ${range(monthName(b.from), monthName(b.to))}.`), " ",
        !b.whole_years && t("No son años completos: las cifras anuales y los promedios dan más peso a las estaciones con más meses.", "These are not whole years: annual figures and averages give more weight to the seasons with more months.")),
      h("div", { class: "charts" },
        b.heat ? heatmap(b) : h("p", { class: "empty" }, t("El detalle por mes y hora no está disponible para esta barra.", "Month and hour detail is not available for this busbar.")),
        costCurve(b, n)));
  }
  function pick(b: Busbar) {
    chosen = b;
    history.replaceState(null, "", `#/emplazamiento/${encodeURIComponent(b.id)}`);
    drawRanking();
    drawDetail();
    detail.scrollIntoView({ block: "start" });
    detail.focus({ preventScroll: true });
  }
  detail.tabIndex = -1;
  if (asked) detail.dataset.start = "";
  const out = h("output", { for: "hours" }, `${n} h`);
  const slider = h("input", { id: "hours", type: "range", min: 0, max: hours.length - 1, step: 1, value: hours.indexOf(n), "aria-valuetext": `${n} h`,
    input: () => { n = hours[+slider.value]; out.value = `${n} h`; slider.setAttribute("aria-valuetext", `${n} h`); drawRanking(); drawDetail(); } });
  const power = h("input", { id: "mw", type: "number", min: 0.1, max: 5000, step: "any", value: mw, inputmode: "decimal",
    input: () => { if (power.checkValidity() && +power.value > 0) { mw = +power.value; drawDetail(); } } });
  const order = h("select", { id: "order", change: () => { by = order.value as typeof by; drawRanking(); } },
    h("option", { value: "cost" }, t("Menor costo", "Lowest cost")), h("option", { value: "free" }, t("Más horas a cero", "Most hours near zero")));
  drawRanking();
  drawDetail();
  return [
    h("div", { class: "hero" }, h("h1", {}, t("Dónde y cuándo la energía cuesta casi cero", "Where and when energy costs almost nothing")),
    h("p", { class: "lead" }, t("Para quien puede elegir la barra y las horas de consumo: baterías, hidrógeno, bombeo, cómputo. Usa el costo marginal real publicado por el Coordinador, no la estimación física.",
      "For anyone who can choose the busbar and the hours of use: batteries, hydrogen, pumping, computing. It uses the real marginal cost published by the grid operator, not the physical estimate.")),
    h("div", { class: "filters" },
      h("div", { class: "grow" }, h("label", { for: "hours" }, t("Horas de operación al día: ", "Hours of operation a day: "), out), slider),
      h("div", {}, h("label", { for: "mw" }, t("Potencia, MW", "Power, MW")), power),
      h("div", {}, h("label", { for: "order" }, t("Ordenar por", "Sort by")), order))),
    h("section", {}, h("h2", {}, t("Ranking de barras", "Busbar ranking")), note, ranking),
    detail,
    h("p", { class: "note" }, t("Solo energía a costo marginal: no incluye peajes, potencia, servicios complementarios ni impuestos, y un consumo grande movería el precio. Salvo donde se indica, supone que se conocen de antemano las horas más baratas de cada día. Es historia, no pronóstico.",
      "Energy at marginal cost only: no tolls, capacity, ancillary services or taxes, and a large load would move the price. Unless stated otherwise it assumes the cheapest hours of each day are known in advance. This is history, not a forecast.")),
  ];
}
