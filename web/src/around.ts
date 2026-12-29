/** What surrounds one plant: the hills on its horizon against the path of the sun, and the trees and buildings next to it. */
import { chart, linePath, scale, ticks, yAxis } from "./chart";
import { h, num, s, t } from "./dom";
import type { Around } from "./data";
import { url } from "./links";

const RAD = Math.PI / 180, FIRST = 130, SPAN = 260;      // from south-east, through north, to south-west
const along = (azimuth: number) => (FIRST - azimuth + 720) % 360;
const shares = (v: number) => (v > 0 && v < 0.1 ? t("menos de 0,1 %", "less than 0.1 %") : `${num(v, 1)} %`);

/** Path of the sun as [place along the horizon, height in degrees], for one declination. */
function path(lat: number, declination: number) {
  const f = lat * RAD, d = declination * RAD, out: [number, number][] = [];
  for (let a = -110; a <= 110; a += 1.5) {
    const e = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(a * RAD));
    out.push([along(Math.atan2(-Math.sin(a * RAD) * Math.cos(d), Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(a * RAD)) / RAD), e / RAD]);
  }
  return out;
}

export function around(x: Around, lat: number): HTMLElement {
  const at = Array.from({ length: SPAN / 10 + 1 }, (_, i) => i), azimuth = (i: number) => (FIRST - i * 10 + 360) % 360, hill = (i: number) => x.h[azimuth(i) / 10];
  const tk = ticks(0, Math.max(20, ...at.map(hill)) * 1.15), top = tk.at(-1)!;
  const side = (i: number) => { const a = azimuth(i); return a > 112 && a < 158 ? t("sureste", "south-east") : a > 67 && a < 113 ? t("este", "east") : a > 22 && a < 68 ? t("noreste", "north-east") : a < 23 || a > 337 ? t("norte", "north") : a > 292 ? t("noroeste", "north-west") : a > 247 ? t("oeste", "west") : t("suroeste", "south-west"); };
  return h("section", { id: "around" }, h("h2", {}, t("Cerros, árboles y construcciones alrededor", "Hills, trees and buildings around it")),
    h("p", { class: "lead" }, t(`En un año despejado, los cerros le quitan ${shares(x.hl)} de la energía y los árboles y construcciones a menos de 200 m, ${shares(x.nl)}.`,
      `In a clear year, hills take ${shares(x.hl)} of its energy, and trees and buildings within 200 m take ${shares(x.nl)}.`)),
    chart({
      title: t("El horizonte de la central", "The horizon of the plant"),
      note: t("Altura de los cerros en grados, mirando del sureste al suroeste por el norte. Bajo esa silueta el sol directo no llega.", "Height of the hills in degrees, looking from south-east to south-west through north. Below that outline direct sun does not arrive."),
      legend: [{ color: "var(--muted)", label: t("Cerros", "Hills"), kind: "bar" }, { color: "var(--sun)", label: t("Sol el 21 de diciembre", "Sun on 21 December"), kind: "line" }, { color: "var(--available)", label: t("Sol el 21 de junio", "Sun on 21 June"), kind: "line" }],
      height: 260, count: at.length, start: 13,
      draw(w, height) {
        const x0 = 40, px = scale(0, SPAN, x0, w - 4), y = scale(0, top, height - 28, 10);
        const sun = (declination: number) => linePath(path(lat, declination).map(([a, e]) => (a <= SPAN && e >= 0 && e <= top ? [px(a), y(e)] as const : null)));
        const mark = (a: number, label: string, anchor: string) => s("text", { class: "tick", x: px(along(a)), y: height - 8, "text-anchor": anchor }, label);
        return {
          body: [...yAxis(tk, y, x0, w, (v) => `${num(v)}°`),
            s("path", { fill: "var(--muted)", "fill-opacity": 0.55, d: `M${px(0)} ${y(0)}L${at.map((i) => `${px(i * 10).toFixed(1)} ${y(hill(i)).toFixed(1)}`).join("L")}L${px(SPAN)} ${y(0)}Z` }),
            s("path", { class: "line", d: sun(-23.44), stroke: "var(--sun)" }), s("path", { class: "line", d: sun(23.44), stroke: "var(--available)" }),
            mark(90, t("Este", "East"), "middle"), mark(0, t("Norte", "North"), "middle"), mark(270, t("Oeste", "West"), "middle")],
          hit: (m) => (m < x0 - 8 ? -1 : Math.max(0, Math.min(at.length - 1, Math.round((m - x0) / (w - 4 - x0) * (at.length - 1))))),
          mark: (i) => ({ x: px(i * 10), y: 30, el: s("line", { class: "cross", x1: px(i * 10), x2: px(i * 10), y1: 10, y2: height - 28 }) }),
        };
      },
      tip: (i) => ({ head: t(`Hacia el ${side(i)}`, `Towards the ${side(i)}`), rows: [{ color: "var(--muted)", label: t("Altura del cerro", "Height of the hill"), value: `${num(hill(i), 1)}°` }] }),
      table: { head: [t("Dirección", "Direction"), t("Altura del cerro", "Height of the hill")], rows: at.map((i) => [`${side(i)} (${azimuth(i)}°)`, `${num(hill(i), 1)}°`]) },
    }),
    h("p", { class: "note" }, t(`Hay árboles en ${x.t} % de los 200 m que la rodean. `, `Trees cover ${x.t} % of the 200 m around it. `),
      !x.o && t("El contorno de esta central no está en el mapa: se usó un cuadrado del tamaño esperado en su punto del catálogo, así que esa cifra es aproximada. ", "The outline of this plant is not mapped: a square of the expected size at its catalogue point was used, so that figure is approximate. "),
      t("Es información del lugar: la estimación publicada no la usa todavía. ", "This describes the site: the published estimate does not use it yet. "), h("a", { href: url("investigacion") }, t("Por qué", "Why"))));
}
