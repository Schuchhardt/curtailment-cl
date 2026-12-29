/** One figure: title, legend, SVG redrawn at its real width, tooltip (pointer, touch and arrow keys) and table twin. */
import { h, s, SERVER, t, type Child } from "./dom";

export interface TipRow { color?: string; value: string; label: string }
export interface Drawing {
  body: SVGElement[];
  /** Nearest item to a point, or -1. */
  hit: (x: number, y: number) => number;
  /** Highlight for an item and where the tooltip points. */
  mark: (i: number) => { x: number; y: number; el: SVGElement };
}
export interface ChartOptions {
  title: string; note?: Child; legend?: { color: string; label: string; kind: "bar" | "line" | "band" | "whisker" }[];
  /** Fixed, or by width when the drawing is arranged differently on a phone. */
  height: number | ((width: number) => number); count: number; step?: number; start?: number;
  draw: (width: number, height: number) => Drawing;
  tip: (i: number) => { head: string; rows: TipRow[] };
  table: { head: string[]; rows: Child[][] };
  footer?: Child;
  /** Mouse click, second tap or Enter on an item. */
  open?: (i: number) => void;
}

const DRAWN = 640;
export function chart(o: ChartOptions): HTMLElement {
  const tall = (w: number) => (typeof o.height === "number" ? o.height : o.height(w));
  const tip = h("div", { class: "tip", hidden: true });
  const live = h("p", { class: "sr", "aria-live": "polite" });
  const svg = s("svg", {
    class: o.open ? "plot opens" : "plot", height: tall(0), tabindex: 0, role: "img",
    "aria-label": `${o.title}. ${t("Use las flechas para recorrer los valores; la tabla está debajo.", "Use the arrow keys to step through values; the table is below.")}${o.open ? t(" Enter abre el elegido.", " Enter opens the chosen one.") : ""}`,
  });
  const box = h("div", { class: "plot-box", style: `height:${tall(0)}px` }, svg, tip);
  let d: Drawing, width = 0, current = -1;

  function select(i: number, speak = false) {
    svg.querySelector(".mark")?.remove();
    current = i;
    tip.hidden = i < 0;
    if (i < 0) return;
    const m = d.mark(i), { head, rows } = o.tip(i);
    const g = s("g", { class: "mark" }, m.el);
    svg.append(g);
    tip.replaceChildren(h("strong", {}, head), h("dl", {}, rows.map((r) => [
      h("dt", {}, r.color && h("i", { style: `background:${r.color}` }), r.label), h("dd", {}, r.value)])));
    const w = tip.offsetWidth;
    const right = m.x + 14 + w <= width;
    tip.style.left = `${Math.max(0, Math.min(right ? m.x + 14 : m.x - 14 - w, width - w))}px`;
    tip.style.top = `${Math.max(0, Math.min(m.y, tall(width)) - 20)}px`;
    if (speak) live.textContent = `${head}. ${rows.map((r) => `${r.label}: ${r.value}`).join(". ")}`;
  }
  const at = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    select(d.hit(e.clientX - r.left, e.clientY - r.top));
  };
  svg.addEventListener("pointermove", at);
  let before = -1;      // a first tap shows the item, a second one opens it
  svg.addEventListener("pointerdown", (e) => { before = current; at(e); if (e.pointerType === "mouse") before = current; });
  if (o.open) svg.addEventListener("click", () => { if (current >= 0 && current === before) o.open!(current); });
  svg.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && select(-1));
  svg.addEventListener("blur", () => select(-1));
  svg.addEventListener("keydown", (e) => {
    const step = o.step ?? 1;
    const move = { ArrowRight: step, ArrowLeft: -step, ArrowDown: step > 1 ? 1 : 0, ArrowUp: step > 1 ? -1 : 0 }[e.key];
    if (e.key === "Escape") return select(-1);
    if (e.key === "Enter" && o.open && current >= 0) return o.open(current);
    if (!move) return;
    e.preventDefault();
    const next = current < 0 ? (o.start ?? 0) : current + move;
    if (next >= 0 && next < o.count) select(next, true);
  });
  if (SERVER) {      // drawn at a usual width and scaled to fit, until the browser draws it at its own
    svg.setAttribute("viewBox", `0 0 ${DRAWN} ${tall(DRAWN)}`);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", String(tall(DRAWN)));
    svg.append(...o.draw(DRAWN, tall(DRAWN)).body);
  } else new ResizeObserver(([entry]) => {
    const w = Math.floor(entry.contentRect.width);
    if (!w || w === width) return;
    width = w;
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(tall(w)));
    box.style.height = `${tall(w)}px`;
    d = o.draw(w, tall(w));
    svg.replaceChildren(...d.body);
    select(-1);
  }).observe(box);

  return h("figure", { class: "chart" },
    h("figcaption", {}, h("h3", {}, o.title), o.note && h("p", { class: "note" }, o.note)),
    o.legend && h("ul", { class: "legend" }, o.legend.map((l) => h("li", {}, h("i", { class: l.kind, style: `--c:${l.color}` }), l.label))),
    box, live, o.footer,
    h("details", {}, h("summary", {}, t("Ver los datos en tabla", "Show the data as a table")), table(o.title, o.table.head, o.table.rows)));
}

export function table(caption: string, head: string[], rows: Child[][]): HTMLElement {
  return h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": caption },
    h("table", {}, h("caption", { class: "sr" }, caption),
      h("thead", {}, h("tr", {}, head.map((x) => h("th", { scope: "col" }, x)))),
      h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c, i) => (i ? h("td", {}, c) : h("th", { scope: "row" }, c))))))));
}

/** Round tick values that cover [lo, hi], zero included. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  lo = Math.min(0, lo);
  hi = Math.max(0, hi);
  if (hi === lo) hi = 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw * 0.999)! * p;
  const out: number[] = [];
  for (let v = Math.floor(lo / step + 1e-9) * step; ; v += step) {
    out.push(+v.toPrecision(12));
    if (v >= hi - 1e-9) return out;
  }
}
export const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

export function yAxis(tk: number[], y: (v: number) => number, x0: number, x1: number, fmt: (v: number) => string) {
  return tk.flatMap((v) => [
    s("line", { class: v === 0 ? "base" : "grid", x1: x0, x2: x1, y1: y(v), y2: y(v) }),
    s("text", { class: "tick", x: x0 - 6, y: y(v), dy: "0.32em", "text-anchor": "end" }, fmt(v)),
  ]);
}
/** Column from the baseline with rounded data end; works for negative values. */
export function column(x: number, w: number, y0: number, y1: number, color: string) {
  const r = Math.min(4, w / 2, Math.abs(y1 - y0)), d = y1 < y0 ? 1 : -1;
  return s("path", {
    fill: color, d: `M${x} ${y0}V${y1 + d * r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 + d * r}V${y0}Z`,
  });
}
/** Path through the non-null points; a gap in the data is a gap in the line. */
export function linePath(p: (readonly [number, number] | null)[]) {
  return p.reduce((d, q, i) => (q ? `${d}${p[i - 1] ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}` : d), "");
}

/** Smooth curve through every point that never rises above or dips below its neighbours (monotone cubic). `at` reads it at any x. */
export function smooth(p: (readonly [number, number])[]) {
  const n = p.length, k = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? k[0] : i === n - 1 ? k[n - 2] : k[i - 1] * k[i] <= 0 ? 0 : (2 * k[i - 1] * k[i]) / (k[i - 1] + k[i])));
  const f = (v: number) => v.toFixed(1);
  const d = p.reduce((s, q, i) => {
    if (!i) return `M${f(q[0])} ${f(q[1])}`;
    const o = p[i - 1], w = (q[0] - o[0]) / 3;
    return `${s}C${f(o[0] + w)} ${f(o[1] + m[i - 1] * w)} ${f(q[0] - w)} ${f(q[1] - m[i] * w)} ${f(q[0])} ${f(q[1])}`;
  }, "");
  const at = (x: number) => {
    const i = Math.max(0, Math.min(n - 2, p.findIndex((q) => q[0] > x) - 1)), last = x >= p[n - 1][0] ? n - 2 : i;
    const [a, b] = [p[last], p[last + 1]], w = b[0] - a[0], u = Math.max(0, Math.min(1, (x - a[0]) / w));
    return (2 * u ** 3 - 3 * u ** 2 + 1) * a[1] + (u ** 3 - 2 * u ** 2 + u) * w * m[last] + (3 * u ** 2 - 2 * u ** 3) * b[1] + (u ** 3 - u ** 2) * w * m[last + 1];
  };
  return { d, at };
}

export interface BarSeries { label: string; color: string; value: (m: string) => number; band?: (m: string) => [number, number] }
/** Two series of monthly columns, with the uncertainty band as a whisker. */
export function monthlyBars(o: { title: string; note: Child; months: string[]; series: BarSeries[]; unit: string;
                                fmt: (v: number) => string; name: (m: string) => string; short: (m: string) => string; band: string }) {
  const { months, series, fmt } = o;
  const all = months.flatMap((m) => series.flatMap((q) => [q.value(m), ...(q.band?.(m) ?? [])]));
  const tk = ticks(Math.min(...all), Math.max(...all));
  const bandText = (q: BarSeries, m: string) => (q.band ? ` (${fmt(q.band(m)[0])} – ${fmt(q.band(m)[1])})` : "");
  return chart({
    title: o.title, note: o.note, height: 280, count: months.length,
    legend: [...series.map((q) => ({ color: q.color, label: q.label, kind: "bar" as const })),
             { color: "var(--ink)", label: o.band, kind: "whisker" as const }],
    draw(w, height) {
      const x0 = 44, y = scale(tk[0], tk.at(-1)!, height - 38, 10), slot = (w - x0) / months.length;
      const bw = Math.min(24, (slot * 0.78 - 2) / series.length), left = (i: number) => x0 + slot * (i + 0.5) - (bw * series.length + 2) / 2;
      const every = Math.ceil(26 / slot);
      return {
        body: [
          ...yAxis(tk, y, x0, w, fmt),
          ...months.flatMap((m, i) => series.flatMap((q, j) => {
            const x = left(i) + j * (bw + 2), out: SVGElement[] = [column(x, bw, y(0), y(q.value(m)), q.color)];
            if (q.band) {
              const [lo, hi] = q.band(m), c = x + bw / 2;
              out.push(s("path", { class: "whisker", d: `M${c - 3} ${y(lo)}h6M${c - 3} ${y(hi)}h6M${c} ${y(lo)}V${y(hi)}` }));
            }
            return out;
          })),
          ...months.flatMap((m, i) => [
            i % every === 0 ? s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 20, "text-anchor": "middle" }, o.short(m)) : null,
            i === 0 || m.endsWith("-01") ? s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 5, "text-anchor": "middle" }, m.slice(0, 4)) : null,
          ]).filter((e) => e !== null),
        ],
        hit: (x) => (x < x0 ? -1 : Math.min(months.length - 1, Math.floor((x - x0) / slot))),
        mark: (i) => ({ x: x0 + slot * (i + 0.5), y: 40, el: s("rect", { class: "hover", x: x0 + slot * i, width: slot, y: 10, height: height - 48 }) }),
      };
    },
    tip: (i) => ({ head: o.name(months[i]), rows: series.map((q) => ({
      color: q.color, label: q.label, value: `${fmt(q.value(months[i]))} ${o.unit}${bandText(q, months[i])}` })) }),
    table: { head: [t("Mes", "Month"), ...series.map((q) => `${q.label}, ${o.unit}${q.band ? ` (${o.band})` : ""}`)],
             rows: months.map((m) => [o.name(m), ...series.map((q) => fmt(q.value(m)) + bandText(q, m))]) },
  });
}
