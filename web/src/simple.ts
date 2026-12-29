/** The simple layer of the overview: one idea per picture, in plain words. Every number comes from the same files as the technical layer. */
import { calm, onView } from "./depth";
import { gwh, h, monthName, monthShort, num, pct, range, s, t, type Child } from "./dom";
import { chart } from "./chart";
import type { Overview, Spread } from "./data";

const DAY = 86_400_000;
/** Electricity use of a Chilean home, kWh a year. Ministerio de Energía, residential survey of 2018. */
const HOME_KWH = 2074;
const HOME_SOURCE = "https://www.energia.gob.cl/sites/default/files/documentos/resumen_ejecutivo_caracterizacion_residencial_2018.pdf";
const sum = (c: number[]) => c.reduce((a, v) => a + v, 0);
const daysOf = (o: Overview) => Math.round((Date.parse(o.period[1]) - Date.parse(o.period[0])) / DAY) + 1;

/** Energy of the whole period from the mean days, MWh, months weighted by their days inside the period. */
function totals(o: Overview) {
  let available = 0, injected = 0;
  for (const [m, d] of Object.entries(o.day)) {
    const from = Math.max(Date.parse(`${m}-01`), Date.parse(o.period[0]));
    const to = Math.min(Date.UTC(+m.slice(0, 4), +m.slice(5), 0), Date.parse(o.period[1]));
    const n = Math.max(0, Math.round((to - from) / DAY) + 1);
    available += n * sum(d.available);
    injected += n * sum(d.injected);
  }
  return { available, injected };
}

export function outOf100(o: Overview): Child {
  const { available, injected } = totals(o), missing = Math.round((1 - injected / available) * 100);
  if (!(missing > 0 && missing < 100)) return false;
  const got = 100 - missing, S = o.same_hours, C = o.zero_price.curtailable;
  const share = (v: number) => num((v / available) * 100);
  return h("section", { id: "share" },
    h("h2", {}, t(`En ${C.plants} centrales del registro oficial se inyectaron unas ${got} de cada 100 partes de la energía disponible estimada`, `At ${C.plants} plants in the official registry, about ${got} of every 100 parts of the estimated available energy were injected`)),
    h("div", { class: "two" },
      gauge(got, missing),
      h("div", { class: "plain" },
        h("ul", { class: "key" },
          h("li", {}, h("i", { class: "got" }), h("span", {}, h("b", {}, got), t(" se inyectaron a la red.", " were injected into the grid."))),
          h("li", {}, h("i", {}), h("span", {}, h("b", {}, missing), t(" son la diferencia entre lo que estimamos disponible y lo inyectado.", " are the difference between what we estimate was available and what was injected.")))),
        h("p", {}, t(`No es todo Chile: son las ${C.plants} centrales solares comparables que figuran en el registro oficial de reducciones. La diferencia puede incluir reducciones, pero también fallas, decisiones de operación o error del modelo.`, `This is not all of Chile: these are the ${C.plants} comparable solar plants that appear in the official curtailment registry. The difference may include curtailment, but also faults, operating decisions or model error.`)),
        h("p", { class: "note" }, t(`Es una estimación, no una medición directa. Las brechas que se detallan más abajo, con su intervalo, equivalen a entre ${share(S.low + C.low)} y ${share(S.high + C.high)} de cada 100.`, `This is an estimate, not a direct measurement. The gaps detailed below, with their interval, amount to between ${share(S.low + C.low)} and ${share(S.high + C.high)} of every 100.`)),
        homes(o))));
}

/** One hundred segments on an arc: the lit ones reached the grid. */
function gauge(got: number, missing: number) {
  const at = (i: number, r: number) => { const a = ((-210 + (i + 0.5) * 2.4) * Math.PI) / 180; return `${(200 + r * Math.cos(a)).toFixed(1)} ${(190 + r * Math.sin(a)).toFixed(1)}`; };
  return onView(s("svg", { class: "gauge", viewBox: "0 0 400 300", role: "img", "aria-label": t(`Cien segmentos: ${got} corresponden a energía inyectada y ${missing} a la diferencia estimada.`, `One hundred segments: ${got} are injected energy and ${missing} the estimated difference.`) },
    ...Array.from({ length: 100 }, (_, i) => s("path", { class: i < got ? "got" : "", style: `--i:${i}`, d: `M${at(i, 132)}L${at(i, 176)}` })),
    s("text", { class: "gauge-n", x: 200, y: 200, "text-anchor": "middle" }, String(got)), s("text", { class: "gauge-of", x: 200, y: 230, "text-anchor": "middle" }, t("de cada 100", "of every 100"))));
}

function homes(o: Overview): Child {
  const S = o.same_hours, n = (mwh: number) => (mwh * 1e3 * 365) / daysOf(o) / HOME_KWH, all = n(S.gap);
  if (!(S.low > 0 && all >= 1)) return false;
  // One house stands for a round number of homes, so that there are between 10 and 20 of them
  const p = 10 ** Math.floor(Math.log10(all)), unit = [1, 0.5, 0.2, 0.1].map((k) => k * p).find((u) => all / u >= 10)!;
  const count = Math.round(all / unit), round = (v: number) => num(+v.toPrecision(2));
  return h("div", { class: "homes" },
    h("h3", {}, t(`En un año, la brecha equivale al consumo eléctrico de ${round(all)} hogares`, `Over a year, the gap equals the electricity use of ${round(all)} homes`)),
    onView(h("div", { class: "houses", "aria-hidden": "true" }, Array.from({ length: count }, (_, i) =>
      s("svg", { viewBox: "0 0 24 24", style: `--i:${i}` }, s("path", { d: "M12 3 2 12h3v9h5v-6h4v6h5v-9h3z" }))))),
    h("p", { class: "note" }, t(`Cada casa son ${num(unit)} hogares. Intervalo: ${range(round(n(S.low)), round(n(S.high)))}. Es una referencia de escala. Solo cuenta la brecha en horas con registro oficial, con `, `Each house is ${num(unit)} homes. Interval: ${range(round(n(S.low)), round(n(S.high)))}. It is only a sense of scale. It counts just the gap in hours with an official entry, at `),
      h("a", { href: HOME_SOURCE }, t(`${num(HOME_KWH)} kWh al año por hogar`, `${num(HOME_KWH)} kWh a year per home`)), "."));
}

/** Two ways of measuring the same hours, on one scale. */
export function twoMeasures(o: Overview): Child {
  const S = o.same_hours, C = o.zero_price.curtailable, P = o.zero_price.placebo;
  const top = Math.max(S.registry, S.high, C.high, 1), w = (v: number) => `${(Math.max(0, Math.min(v, top)) / top) * 100}%`;
  const bar = (name: string, who: string, color: string, v: number, band?: [number, number]) => h("div", { class: "hbar" },
    h("p", {}, h("b", {}, name), " ", h("span", {}, who)),
    h("div", { class: "hbar-line" }, h("div", { class: "hbar-track" }, h("i", { style: `width:${w(v)};background:var(${color})` }),
      band && h("em", { style: `left:${w(band[0])};right:calc(100% - ${w(band[1])})` })), h("strong", {}, `${gwh(v)} GWh`)));
  return [
    onView(h("div", { class: "hbars" },
      bar(t("Reducciones anotadas oficialmente", "Officially recorded reductions"), t("En el registro del Coordinador.", "In the grid operator's registry."), "--registry", S.registry),
      bar(t("Diferencia estimada entre disponible e inyectada", "Estimated difference between available and injected"), t("En las mismas horas y centrales. El valor del registro no entra en el cálculo.", "In the same hours and plants. The registry value does not enter the calculation."), "--available", S.gap, [S.low, S.high]),
      bar(t("Diferencia en horas de precio cero sin reducción registrada", "Difference in zero-price hours with no recorded reduction"), t("No demuestra por sí sola que haya habido un vertimiento.", "On its own it does not prove there was curtailment."), "--available", C.gap, [C.low, C.high]))),
    h("p", { class: "note" }, h("span", { class: "margin-key", "aria-hidden": "true" }), t(`La línea delgada es el intervalo de 90 %. Repetimos la última cuenta en ${num(P.plants)} centrales de control, que no figuran en el registro: debía dar cerca de cero y dio ${gwh(P.gap)} GWh (${range(gwh(P.low), gwh(P.high))}).`, `The thin line is the 90 % interval. We repeated the last calculation at ${num(P.plants)} control plants, which are not in the registry: it should be close to zero and came to ${gwh(P.gap)} GWh (${range(gwh(P.low), gwh(P.high))}).`)),
  ];
}
export const measuresAgree = (o: Overview) => o.same_hours.registry > 0 && Math.abs(o.same_hours.gap / o.same_hours.registry - 1) <= o.limits.gate3;

/** Month by hour: where the day loses its energy. */
export function whenMap(o: Overview): Child {
  const months = Object.keys(o.day), H0 = 5, H1 = 22, rows = H1 - H0;
  const gap = (m: string, k: number) => o.day[m].available[k] - o.day[m].injected[k];
  const top = Math.max(...months.flatMap((m) => Array.from({ length: rows }, (_, k) => gap(m, H0 + k))));
  if (!(top > 0)) return false;
  const daily = months.map((m) => sum(o.day[m].available) - sum(o.day[m].injected)), worst = daily.indexOf(Math.max(...daily)), least = daily.indexOf(Math.min(...daily));
  const byHour = Array.from({ length: 24 }, (_, k) => sum(months.map((m) => gap(m, k))));
  const lost = sum(byHour), middle = sum(byHour.slice(10, 18)) / lost;
  // Steps of a round size: five shades above "almost nothing"
  const raw = top / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw)! * p;
  const level = (v: number) => (v < step / 4 ? 0 : Math.min(5, Math.floor(v / step) + 1)), gw = (v: number, k = 1) => num(v / 1e3, k);
  const digits = step % 100 ? 2 : 1, hour = (k: number) => `${k}:00–${k + 1}:00`, ch = 17, H = rows * ch + 34;
  const cell = (i: number) => [months[Math.floor(i / rows)], H0 + (i % rows)] as const;
  return h("section", { id: "when" }, h("h2", {}, t("¿Cuándo aparece la diferencia? Con el sol alto y en los meses de más luz", "When does the difference appear? Under high sun, in the brightest months")),
    h("p", { class: "lead" }, t(`En esas mismas ${o.zero_price.curtailable.plants} centrales. Cada columna es un mes y cada fila, una hora del día. Mientras más marcado el color, mayor la diferencia entre energía disponible estimada e inyectada. El ${pct(middle)} se concentra entre las 10 y las 18 h.`, `At those same ${o.zero_price.curtailable.plants} plants. Each column is a month and each row an hour of the day. The stronger the colour, the larger the difference between estimated available and injected energy. ${pct(middle)} falls between 10:00 and 18:00.`)),
    onView(chart({
      title: t("Diferencia entre energía disponible estimada e inyectada, por mes y hora", "Difference between estimated available and injected energy, by month and hour"),
      note: t(`El mes con mayor diferencia fue ${monthName(months[worst])}, con ${gw(daily[worst])} GWh por día; el de menor, ${monthName(months[least])}, ${daily[least] < 500 ? "casi sin diferencia" : `con ${gw(daily[least])}`}.`, `The month with the largest difference was ${monthName(months[worst])}, with ${gw(daily[worst])} GWh a day; the smallest, ${monthName(months[least])}, ${daily[least] < 500 ? "with almost none" : `with ${gw(daily[least])}`}.`),
      height: H, count: months.length * rows, step: rows, start: 7,
      draw(w) {
        const x0 = 44, cw = (w - x0) / months.length, every = Math.ceil(26 / cw), g = cw > 12 ? 2 : 1;
        return {
          body: [
            ...months.flatMap((m, i) => Array.from({ length: rows }, (_, k) =>
              s("rect", { class: "cell-in", style: `--i:${i}`, x: x0 + i * cw, y: k * ch, width: cw - g, height: ch - g, rx: 2, fill: `var(--seq${level(gap(m, H0 + k))})` }))),
            ...[6, 9, 12, 15, 18, 21].map((k) => s("text", { class: "tick", x: x0 - 6, y: (k - H0) * ch + ch / 2, dy: "0.32em", "text-anchor": "end" }, `${k} h`)),
            ...months.flatMap((m, i) => [
              i % every === 0 ? s("text", { class: "tick", x: x0 + (i + 0.5) * cw, y: H - 20, "text-anchor": "middle" }, monthShort(m)) : null,
              i === 0 || m.endsWith("-01") ? s("text", { class: "tick", x: x0 + (i + 0.5) * cw, y: H - 5, "text-anchor": "middle" }, m.slice(0, 4)) : null,
            ]).filter((e) => e !== null),
          ],
          hit: (x, y) => (x < x0 || y < 0 || y >= rows * ch ? -1 : Math.min(months.length - 1, Math.floor((x - x0) / cw)) * rows + Math.floor(y / ch)),
          mark: (i) => {
            const x = x0 + Math.floor(i / rows) * cw, y = (i % rows) * ch;
            return { x: x + cw / 2, y, el: s("rect", { class: "outline", x, y, width: cw - g, height: ch - g, rx: 2 }) };
          },
        };
      },
      tip: (i) => { const [m, k] = cell(i), d = o.day[m]; return { head: `${monthName(m)}, ${hour(k)}`, rows: [
        { label: t("Diferencia", "Difference"), value: `${gw(gap(m, k), 2)} GW` },
        { label: t("Disponible estimado", "Estimated available"), value: `${gw(d.available[k], 2)} GW` }, { label: t("Se inyectó", "Injected"), value: `${gw(d.injected[k], 2)} GW` }] }; },
      footer: h("ul", { class: "ramp" }, [t("Casi nada", "Almost nothing"), ...[1, 2, 3, 4, 5].map((k) => (k === 1 ? `< ${gw(step, digits)} GW` : k === 5 ? `≥ ${gw(step * 4, digits)} GW` : `${gw(step * (k - 1), digits)}–${gw(step * k, digits)}`))].map((x, i) =>
        h("li", {}, h("i", { style: `background:var(--seq${i})` }), x))),
      table: { head: [t("Hora", "Hour"), ...months.map((m) => `${monthName(m)}, MW`)], rows: Array.from({ length: rows }, (_, k) => [hour(H0 + k), ...months.map((m) => num(gap(m, H0 + k)))]) },
    })));
}

const panel = (x: number, y: number) => s("g", { transform: `translate(${x} ${y})` },
  s("path", { class: "art-panel", d: "M8 0h40l8 26H0z" }), s("path", { class: "art-seam", d: "M4 13h48M21 0l-3 26M35 0l3 26" }), s("path", { class: "art-line", d: "M28 26v12M18 38h20" }));
const city = (x: number, y: number) => s("path", { class: "art-city", transform: `translate(${x} ${y})`, d: "M0 48V18h14v30zM17 48V0h16v48zM36 48V26h14v22z" });
const pylon = (x: number, y: number) => s("path", { class: "art-line", transform: `translate(${x} ${y})`, d: "M-8 44 0 0l8 44M-10 10h20M-7 20H7M-5 28l11 16M5 28l-11 16" });
const dots = (n: number, cls: (i: number) => string, cy: (i: number) => number) => Array.from({ length: n }, (_, i) => s("circle", { class: `flow ${cls(i)}`, r: 4.5, cx: 78, cy: cy(i), style: `--i:${i}` }));

/** The two stated reasons as moving pictures. Drawings, not data: the shares beside them are the data. */
export function reasons(o: Overview): Child {
  const R = o.congestion?.registry;
  if (!R) return false;
  const line = R.line_share, [a, b] = R.line_share_interval_90;
  const surplus = s("svg", { viewBox: "0 0 360 150", role: "img", "aria-label": t("Una central envía energía a una ciudad que ya tiene toda la que necesita. Parte de la energía no sale de la central.", "A plant sends energy to a city that already has all it needs. Part of the energy never leaves the plant.") },
    s("circle", { class: "art-sun", cx: 44, cy: 28, r: 15 }), s("path", { class: "art-wire", d: "M72 92H286" }), panel(16, 74), pylon(140, 92), pylon(220, 92), city(290, 70),
    s("rect", { class: "art-gauge", x: 290, y: 40, width: 50, height: 10, rx: 5 }), s("rect", { class: "art-full", x: 292, y: 42, width: 46, height: 6, rx: 3 }),
    s("text", { class: "art-text", x: 350, y: 30, "text-anchor": "end" }, t("Ya tiene suficiente", "Has enough")),
    ...dots(9, (i) => (i % 3 === 1 ? "turned" : "through"), () => 92));
  const queue = s("svg", { viewBox: "0 0 360 150", role: "img", "aria-label": t("Una central envía energía a una ciudad que la necesita, pero la línea del medio es angosta y no toda alcanza a pasar.", "A plant sends energy to a city that needs it, but the line in between is narrow and not all of it gets through.") },
    s("circle", { class: "art-sun", cx: 44, cy: 28, r: 15 }), s("path", { class: "art-pipe", d: "M74 80H160L190 87H286V97H190L160 104H74Z" }), panel(16, 74), pylon(238, 97), city(290, 70),
    s("text", { class: "art-text", x: 238, y: 70, "text-anchor": "middle" }, t("Línea al límite", "Line at its limit")),
    ...dots(9, (i) => (i % 3 === 1 ? "narrow" : "stuck"), (i) => [92, 86, 98][i % 3]));
  const scenes = onView(h("div", { class: "scenes" }));
  const card = (art: SVGElement, color: string, share: number, lo: number, hi: number, title: string, text: string) => h("div", { class: "scene" }, art,
    h("p", { class: "big" }, h("i", { style: `background:var(${color})` }), pct(share)), h("h3", {}, title), h("p", {}, text), h("p", { class: "note" }, t(`Entre ${pct(lo)} y ${pct(hi)}, contando el margen.`, `Between ${pct(lo)} and ${pct(hi)}, counting the margin.`)));
  scenes.append(
    card(surplus, "--system", 1 - line, 1 - b, 1 - a, t("Sobra energía en todo el sistema", "Surplus in the whole system"), t("A mediodía puede haber más energía solar de la que el sistema consume o almacena en ese momento.", "At midday there can be more solar energy than the system uses or stores at that moment.")),
    card(queue, "--line", line, a, b, t("Una línea o subestación está al límite", "A line or substation is at its limit"), t("La energía se necesita en otra parte, pero la red no puede transportarla toda.", "The energy is needed elsewhere, but the grid cannot carry all of it.")));
  const button = h("button", { "aria-pressed": "false", click: () => {
    const off = scenes.classList.toggle("paused");
    button.setAttribute("aria-pressed", String(off));
  } }, t("Pausar la animación", "Pause the animation"));
  return [scenes, h("p", { class: "note under-scenes" }, t("Los dibujos son ilustraciones. Los porcentajes son la parte de la brecha, en horas con registro oficial, según el motivo que declaró el Coordinador.", "The drawings are illustrations. The percentages are the share of the gap, in hours with an official entry, by the reason the operator stated."), " ", !calm() && button)];
}

// Outlines of the zones, simplified from Natural Earth (public domain)
const MAP: Record<string, [y: number, d: string]> = {
  norte_grande: [84, "M53 118L54 109L56 109L58 106L62 80L59 69L60 49L57 24L63 22L66 18L65 12L71 9L74 17L78 19L76 21L79 35L88 44L84 49L86 53L85 55L82 56L84 60L83 62L87 65L86 70L91 77L93 89L95 92L97 100L96 105L100 106L107 105L110 109L105 127L91 133L87 137L86 141L89 146L86 149L79 151L78 156L61 157L53 163L51 159L53 153L56 150L54 135L57 118L55 117Z"],
  norte_chico: [212, "M39 274L36 243L37 238L41 237L41 234L43 231L42 223L39 220L39 215L44 205L46 192L48 191L48 183L50 180L52 163L61 157L77 156L79 151L86 149L85 153L88 165L85 170L90 178L89 181L85 183L82 183L76 197L69 205L66 218L62 221L64 230L63 235L66 237L64 241L60 241L58 251L59 253L57 255L56 254L54 258L56 267L59 269L57 271L58 274L48 270L40 271Z"],
  centro: [308, "M57 326L54 329L56 330L57 343L52 347L52 350L41 350L31 344L25 346L24 343L19 343L22 338L21 334L28 325L32 312L31 308L37 300L35 290L38 288L40 282L41 277L39 273L40 271L48 269L58 274L61 279L61 283L63 286L61 291L63 293L66 293L64 302L66 310L62 311L58 319Z"],
  sur: [386, "M5 419L5 413L9 411L10 412L9 408L12 402L7 386L8 379L5 371L6 369L6 363L12 363L12 356L14 353L16 355L18 343L20 342L26 345L31 344L41 349L46 349L46 354L44 357L46 362L44 365L46 368L44 372L48 386L50 388L48 392L41 395L39 407L36 407L38 412L34 418L37 419L36 422L31 426L23 426L17 424L16 421Z"],
};
export function whereMap(o: Overview, names: Record<string, [string, string, string]>): Child {
  const rows = Object.keys(MAP).filter((k) => o.zones[k]), v = (k: string) => o.zones[k].registry_gwh_all;
  const top = Math.max(...rows.map(v)), H = 432;
  if (!(top > 0)) return false;
  return onView(h("div", { class: "where" },
    s("svg", { class: "chile", viewBox: `0 0 112 ${H}`, "aria-hidden": "true" }, rows.map((k) => s("path", { d: MAP[k][1], style: `--share:${Math.round((v(k) / top) * 100)}%` }))),
    h("ul", {}, rows.map((k) => h("li", { style: `--y:${(MAP[k][0] / H) * 100}%` },
      h("p", {}, h("b", {}, t(names[k][0], names[k][1])), h("small", {}, names[k][2])),
      h("div", { class: "hbar-line" }, h("div", { class: "hbar-track" }, h("i", { style: `width:${(v(k) / top) * 100}%;background:var(--registry)` })), h("strong", {}, `${num(v(k))} GWh`)))))));
}
export function northShare(o: Overview): number {
  const v = (k: string) => o.zones[k]?.registry_gwh_all ?? 0, all = sum(Object.keys(o.zones).map(v));
  return all > 0 ? (v("norte_grande") + v("norte_chico")) / all : 0;
}

/** The four gates as plain questions, with the same names on every page. */
export const gateNames = () => [
  t("¿El modelo reproduce la generación cuando no hay restricciones?", "Does the model reproduce generation when there are no restrictions?"),
  t("¿Un segundo método, que no usa radiación, obtiene resultados similares?", "Does a second method, which uses no irradiance, give similar results?"),
  t("¿Los resultados son consistentes con el registro oficial?", "Are the results consistent with the official registry?"),
  t("¿La diferencia observada se relaciona con las condiciones del sistema?", "Is the observed difference related to the conditions of the system?")];

/** The total can match because errors cancel out, and this says how often it does. */
const spreadText = (s: Spread | null | undefined, limit: number) => (s?.plants ? t(` Es una prueba del total: de las ${s.plants} centrales con más de ${s.over} GWh en el registro, solo ${s.inside} están por sí solas dentro de ese ${num(limit * 100)} %. Las demás se desvían hacia arriba o hacia abajo y en parte se compensan.`,
  ` It tests the total: of the ${s.plants} plants with more than ${s.over} GWh in the registry, only ${s.inside} are within that ${num(limit * 100)} % on their own. The others deviate up or down and partly cancel out.`) : "");

/** The answers follow the result, never the other way round. */
export function gateAnswers(o: Overview): { pass: boolean; question: string; answer: string }[] {
  const { gate1: a, gate2: b, gate3: c, gate4: d } = o.gates, L = o.limits, all = Object.entries(a.months);
  const out = all.filter(([, m]) => !(m.rmse <= L.rmse && m.mae <= L.mae && Math.abs(m.bias) <= L.bias)), good = all.length - out.length;
  const off0 = d.placebo.interval_90[0] > 0 || d.placebo.interval_90[1] < 0, names = gateNames();
  const months = (join: string) => out.map(([m, x]) => t(`${monthName(m)} (sesgo de ${num(x.bias, 1)} %, error medio de ${num(x.mae, 1)} %)`, `${monthName(m)} (bias of ${num(x.bias, 1)} %, mean error of ${num(x.mae, 1)} %)`)).join(join);
  const answers = [
    t(`En ${good} de ${all.length} meses, y exigimos todos. En el período completo, el error medio de la flota es de ${num(a.fleet.mae, 1)} % de la capacidad.`, `In ${good} of ${all.length} months, and we require all of them. Over the whole period, the mean fleet error is ${num(a.fleet.mae, 1)} % of capacity.`)
      + (out.length ? t(` Fuera del límite: ${months("; ")}. El sesgo puede llegar a ±${num(L.bias)} % y el error medio a ${num(L.mae)} %.`, ` Outside the limit: ${months("; ")}. Bias may reach ±${num(L.bias)} % and mean error ${num(L.mae)} %.`) : "")
      + (a.pass ? "" : t(" Mientras no pase, no llamamos vertimiento a ninguna diferencia.", " Until it passes, we do not call any difference curtailment.")),
    (b.pass ? t(`Sí. Con cielo despejado difieren en ${num(b.fleet.mae, 1)} % de la capacidad.`, `Yes. Under clear skies they differ by ${num(b.fleet.mae, 1)} % of capacity.`)
      : t(`No lo suficiente: difieren en ${num(b.fleet.mae, 1)} % de la capacidad.`, `Not enough: they differ by ${num(b.fleet.mae, 1)} % of capacity.`))
      + t(` Ambos se ajustan con la generación de la misma central, así que no son del todo independientes. El criterio se redefinió en la versión 2, después de ver que el anterior no pasaba; con el anterior, la diferencia es de ${num(b.against_central_estimate.mae, 1)} %, y el límite es ${num(L.mae)} %.`,
        ` Both are fitted on the output of the same plant, so they are not fully independent. The criterion was redefined in version 2, after seeing the earlier one fail; with the earlier one the difference is ${num(b.against_central_estimate.mae, 1)} %, and the limit is ${num(L.mae)} %.`),
    t(`En las horas con registro, la estimación directa da ${num(Math.abs(c.ratio - 1) * 100)} % ${c.ratio >= 1 ? "más" : "menos"} que el total oficial. Aceptamos hasta ${num(L.gate3 * 100)} %. Sirve para detectar errores de escala, no para demostrar exactitud: el registro depende de un pronóstico.${spreadText(c.spread, L.gate3)}`,
      `In hours with a registry entry, the direct estimate comes ${num(Math.abs(c.ratio - 1) * 100)} % ${c.ratio >= 1 ? "above" : "below"} the official total. We accept up to ${num(L.gate3 * 100)} %. It catches errors of scale and does not prove accuracy: the registry depends on a forecast.${spreadText(c.spread, L.gate3)}`),
    t(`Las centrales de control no deberían mostrar una brecha adicional a precio cero. Dan ${num(d.placebo.gap_pct_capacity, 1)} % de la capacidad, con intervalo de ${range(num(d.placebo.interval_90[0], 1), num(d.placebo.interval_90[1], 1))}. ${d.pass ? "Los demás criterios también se cumplen." : off0 ? "El intervalo debía incluir el cero: queda error propio del modelo." : "Falla otro criterio, que está en el detalle."}`,
      `Control plants should show no additional gap at zero price. They give ${num(d.placebo.gap_pct_capacity, 1)} % of capacity, with an interval of ${range(num(d.placebo.interval_90[0], 1), num(d.placebo.interval_90[1], 1))}. ${d.pass ? "The other criteria are met too." : off0 ? "The interval had to include zero: some model error remains." : "Another criterion fails; see the detail."}`),
  ];
  return [a, b, c, d].map((g, i) => ({ pass: g.pass, question: names[i], answer: answers[i] }));
}
export const trust = (o: Overview): HTMLElement => onView(h("ol", { class: "trust" }, gateAnswers(o).map(({ pass: ok, question, answer }) =>
  h("li", { class: ok ? "ok" : "no" }, h("span", { class: "sign", role: "img", "aria-label": ok ? t("Pasa", "Pass") : t("No pasa", "Fail") }, ok ? "✓" : "✕"), h("div", {}, h("h3", {}, question), h("p", {}, answer))))));
/** Said wherever the gates are introduced. */
export const gatesIntro = () => t("Aplicamos cuatro pruebas para evaluar si las estimaciones son suficientemente confiables. Publicamos los resultados de todas ellas, incluso cuando alguna no cumple los límites establecidos.",
  "We apply four tests to judge whether the estimates are reliable enough. We publish the results of all of them, even when one does not meet its limits.");
export const gatesChanged = () => t("Los límites no se ajustan al resultado. Dos pruebas sí cambiaron durante el desarrollo: la segunda se redefinió después de verla fallar, y a la cuarta se le agregó el grupo de control, que la hace más exigente.",
  "The limits are not adjusted to the outcome. Two tests did change during development: the second was redefined after seeing it fail, and the control group was added to the fourth, which makes it stricter.");
