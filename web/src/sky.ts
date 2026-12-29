/** Maps: every plant as a dot, by zone, and the satellite view of one plant (Google, only when the reader asks for it). */
import { chart, type Drawing } from "./chart";
import { h, num, s, SERVER, t, type Child } from "./dom";
import { url } from "./links";
import { plants, positions, type Plant, type ZoneMap } from "./data";

/** Steps of the official registry over the whole period, GWh. */
const STEPS = [25, 50, 100, 200];
const shade = (i: number) => `color-mix(in srgb, var(--registry) ${[22, 42, 62, 82, 100][i]}%, var(--surface))`;
const step = (p: Plant) => STEPS.filter((v) => p.registry / 1e3 >= v).length;
const fill = (p: Plant) => (p.in_registry ? shade(step(p)) : "var(--muted)");
const radius = (p: Plant) => Math.max(2, 0.72 * Math.sqrt(p.mw));
const size = (p: Plant) => `${num(p.mw, 1)} MW`;
const listed = (p: Plant) => (p.in_registry ? `${num(p.registry / 1e3, 1)} GWh` : t("no figura", "not listed"));

const HEAD = 44, FOOT = 26, PAD = 14, NARROW = 700;
/** Kilometres per degree of latitude. */
const KM = 111.2;

function draw(rows: Plant[], zones: Record<string, ZoneMap>, names: Record<string, [string, string, string]>, w: number, height: number): Drawing {
  const keys = Object.keys(zones), lines = w < NARROW ? [keys.slice(0, 2), keys.slice(2)] : [keys], tall = height / lines.length;
  const shown = new Set(rows.map((p) => p.id)), count = (k: string) => Object.keys(zones[k].plants).filter((id) => shown.has(+id)).length;
  const body: SVGElement[] = [], at = new Map<number, [number, number]>();
  lines.forEach((line, j) => {
    // Each zone at its own scale: the largest that fits the height, all reduced alike when the row is too wide
    const frames = line.map((k) => {
      const lon = zones[k].outline.map((p) => p[0]), lat = zones[k].outline.map((p) => p[1]);
      const west = Math.min(...lon), north = Math.max(...lat), south = Math.min(...lat), squeeze = Math.cos(((north + south) / 2) * Math.PI / 180);
      const across = (Math.max(...lon) - west) * squeeze, scale = (tall - HEAD - FOOT) / (north - south);
      return { k, west, north, south, squeeze, across, scale };
    });
    const room = w - PAD * (line.length - 1), wide = frames.reduce((a, f) => a + f.across * f.scale, 0), cut = Math.min(1, room / wide);
    const gap = line.length > 1 ? Math.min(90, (w - wide * cut) / (line.length - 1)) : 0;
    let left = (w - wide * cut - gap * (line.length - 1)) / 2;
    for (const f of frames) {
      const k = f.scale * cut, x0 = left, y0 = tall * j + HEAD, x = (lon: number) => x0 + (lon - f.west) * f.squeeze * k, y = (lat: number) => y0 + (f.north - lat) * k;
      left += f.across * k + gap;
      const km = [200, 100, 50].find((v) => (v / KM) * k <= 60) ?? 50, bar = (km / KM) * k, end = y(f.south) + 16;
      body.push(
        s("text", { class: "direct", x: x0, y: tall * j + 16 }, t(names[f.k][0], names[f.k][1])),
        s("text", { class: "tick", x: x0, y: tall * j + 32 }, t(`${num(count(f.k))} centrales`, `${num(count(f.k))} plants`)),
        s("path", { class: "land", d: `M${zones[f.k].outline.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("L")}Z` }),
        s("path", { class: "km", d: `M${x0} ${end - 4}v4h${bar.toFixed(1)}v-4` }), s("text", { class: "tick", x: x0 + bar + 6, y: end + 1 }, `${km} km`));
      for (const [id, [lat, lon]] of Object.entries(zones[f.k].plants)) at.set(+id, [x(lon), y(lat)]);
    }
  });
  // Small and unlisted plants go below; the listed ones on top, large first, so none is hidden
  const order = [...rows.keys()].sort((a, b) => +rows[a].in_registry - +rows[b].in_registry || rows[b].mw - rows[a].mw);
  const xy = (i: number) => at.get(rows[i].id)!;
  body.push(...order.map((i) => s("circle", { class: rows[i].in_registry ? "plant listed" : "plant", cx: xy(i)[0].toFixed(1), cy: xy(i)[1].toFixed(1), r: radius(rows[i]).toFixed(1), fill: fill(rows[i]) })));
  return {
    body,
    hit(px, py) {
      let best = -1, least = 14;
      for (const i of order) {      // distance to the edge of the dot; on a tie, the one drawn on top
        const d = Math.max(0, Math.hypot(xy(i)[0] - px, xy(i)[1] - py) - radius(rows[i]));
        if (d <= least) { least = d; best = i; }
      }
      return best;
    },
    mark: (i) => ({ x: xy(i)[0], y: xy(i)[1], el: s("circle", { class: "outline", cx: xy(i)[0], cy: xy(i)[1], r: radius(rows[i]) + 3 }) }),
  };
}

function plantMap(all: Plant[], zones: Record<string, ZoneMap>, names: Record<string, [string, string, string]>): HTMLElement {
  const placed = new Set(Object.values(zones).flatMap((z) => Object.keys(z.plants).map(Number)));
  const rows = all.filter((p) => placed.has(p.id)).sort((a, b) => +b.in_registry - +a.in_registry || b.registry - a.registry || b.mw - a.mw);
  const label = (i: number) => (i === 0 ? `< ${STEPS[0]} GWh` : i === STEPS.length ? `≥ ${STEPS[i - 1]} GWh` : `${STEPS[i - 1]}–${STEPS[i]} GWh`);
  return chart({
    title: t(`Las ${num(rows.length)} centrales, una por una`, `The ${num(rows.length)} plants, one by one`),
    note: t("Cada punto es una central. El tamaño es su capacidad; el color, la energía que el registro oficial anotó como reducida en todo el período. Cada zona tiene su propia escala. Elija un punto para abrir la central.",
      "Each dot is a plant. Size is its capacity; colour, the energy the official registry recorded as curtailed over the whole period. Each zone has its own scale. Choose a dot to open the plant."),
    height: (w) => (w < NARROW ? 760 : 500), count: rows.length,
    draw: (w, height) => draw(rows, zones, names, w, height),
    open: (i) => { location.href = url("planta", rows[i].id); },
    tip: (i) => ({ head: rows[i].name, rows: [
      { label: t("Comuna", "Commune"), value: rows[i].commune }, { label: t("Capacidad", "Capacity"), value: size(rows[i]) },
      { color: "var(--registry)", label: t("Registro", "Registry"), value: listed(rows[i]) }] }),
    footer: h("ul", { class: "ramp" }, [...STEPS, 0].map((_, i) => h("li", {}, h("i", { style: `background:${shade(i)}` }), label(i))),
      h("li", {}, h("i", { style: "background:var(--muted)" }), t("No figura en el registro", "Not in the registry"))),
    table: { head: [t("Central", "Plant"), t("Comuna", "Commune"), t("Región", "Region"), t("Capacidad", "Capacity"), t("Registro", "Registry")],
      rows: rows.map((p) => [h("a", { href: url("planta", p.id) }, p.name), p.commune, p.region, size(p), listed(p)]) },
  });
}

/** The map of plants. Its files are read when the reader comes near, so the first load stays light. */
export function plantDots(names: Record<string, [string, string, string]>): HTMLElement {
  const box = h("div", { class: "dots" });
  const fill = async () => {
    try {
      const [all, zones] = await Promise.all([plants(), positions()]);
      // The made-up plants of the sample have no position: no map then
      if (all.some((p) => Object.values(zones).some((z) => z.plants[p.id]))) box.replaceChildren(plantMap(all, zones, names));
      else box.remove();
    } catch {
      box.replaceChildren(h("p", { class: "empty" }, t("No se pudo cargar el mapa de centrales. ", "The map of plants could not be loaded. "), h("button", { click: fill }, t("Reintentar", "Try again"))));
    }
  };
  if (SERVER) return box;
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); void fill(); } }, { rootMargin: "600px" });
  near.observe(box);
  return box;
}

/** Public by nature: it travels in the page. It must be restricted to the Maps Embed API and to the domain of the site. */
const KEY: string = __MAPS_KEY__;
/** Zoom that shows the plant and its surroundings, by capacity. */
const zoom = (mw: number) => (mw >= 250 ? 13 : mw >= 30 ? 14 : mw >= 5 ? 15 : 16);

/** Satellite view of a plant. Google is contacted only after the click; without a key only the link remains. */
export function satellite(p: Plant, [lat, lon]: [number, number], corrected: boolean): Child {
  const place = `${lat},${lon}`, view = h("div", { class: "sky" });
  const link = h("a", { href: `https://www.google.com/maps/@?${new URLSearchParams({ api: "1", map_action: "map", center: place, zoom: String(zoom(p.mw)), basemap: "satellite" })}`, target: "_blank", rel: "noopener" },
    t("Abrir en Google Maps", "Open in Google Maps"));
  const show = () => {
    const frame = h("iframe", { title: t(`Vista satelital de ${p.name}`, `Satellite view of ${p.name}`), allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin", tabindex: 0,
      src: `https://www.google.com/maps/embed/v1/place?${new URLSearchParams({ key: KEY, q: place, zoom: String(zoom(p.mw)), maptype: "satellite", language: t("es", "en") })}` });
    view.replaceChildren(frame);
    frame.focus({ preventScroll: true });
  };
  if (KEY) view.append(h("button", { click: show }, t("Ver desde el satélite", "See it from the satellite")), h("p", { class: "note" }, t("Al abrirla, el navegador se conecta con Google.", "Opening it connects the browser to Google.")));
  return h("section", { id: "sky" }, h("h2", {}, t("La central desde el satélite", "The plant from the satellite")), KEY ? view : false,
    h("p", { class: "note" }, corrected ? [t("El catálogo del Coordinador ubica esta central lejos de sus paneles. Aquí se usa la posición de ", "The grid operator's catalogue places this plant elsewhere, away from its panels. The position used here comes from "),
      h("a", { href: "https://www.openstreetmap.org/copyright" }, "OpenStreetMap"), t(", revisada con imágenes satelitales. ", ", checked against satellite images. ")] : t("Ubicación según el catálogo del Coordinador: puede marcar un acceso o un punto cercano a los paneles, y la foto puede ser anterior a la central. ",
      "Position from the grid operator's catalogue: it may mark an entrance or a point near the panels, and the picture may be older than the plant. "), link, "."));
}
