/** Search for a plant on a map: zoom, drag or choose a region, and pick a dot or a name of the list. Drawn here, no outside service. */
import { h, num, s, SERVER, t } from "./dom";
import { url } from "./links";
import type { Plant, ZoneMap } from "./data";

interface View { x: number; y: number; k: number }          // centre in projected units, pixels per unit
interface Dot { p: Plant; x: number; y: number }

const project = (lat: number, lon: number): [number, number] => [lon * Math.PI / 180, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
const CLOSEST = 200_000;      // about 12 km across a phone
const SHOWN = 60;             // names in the list; moving closer narrows it
const REACH = 14;             // pixels around a dot that still choose it
const KEPT = "finder";        // the reader comes back to the same place
interface Kept { view: View; region: string }
const kept = (): Kept | null => { try { return JSON.parse(sessionStorage.getItem(KEPT) ?? "null"); } catch { return null; } };

export function finder(all: Plant[], zones: Record<string, ZoneMap>, current: number | null): HTMLElement | null {
  const spots = Object.assign({}, ...Object.values(zones).map((z) => z.plants)) as Record<string, [number, number]>;
  const dots: Dot[] = all.filter((p) => spots[p.id]).map((p) => { const [x, y] = project(...spots[p.id]); return { p, x, y }; })
    .sort((a, b) => +a.p.in_registry - +b.p.in_registry || b.p.mw - a.p.mw);       // drawn in this order: listed ones on top, small over large
  if (!dots.length) return null;
  const land = Object.values(zones).map((z) => z.outline.map(([lon, lat]) => project(lat, lon)));
  const regions = [...new Set(dots.map((d) => d.p.region))].map((name) => ({ name, dots: dots.filter((d) => d.p.region === name) }))
    .sort((a, b) => mean(a.dots, "y") - mean(b.dots, "y"));       // north to south
  const byCommune = new Map<string, Dot[]>();
  for (const d of dots) byCommune.set(d.p.commune, [...(byCommune.get(d.p.commune) ?? []), d]);
  const communes = [...byCommune].map(([name, dots]) => ({ name, dots }));

  let w = 0, tall = 0, view: View = { x: 0, y: 0, k: 0 }, floor = 0, lit = -1, frame = 0;
  const svg = s("svg", { class: "finder-map", tabindex: 0, role: "group",
    "aria-label": t("Mapa de centrales. Flechas para moverse, más y menos para acercar o alejar. Las centrales a la vista están en la lista.", "Map of plants. Arrows to move, plus and minus to zoom. The plants in view are in the list.") });
  const tip = h("div", { class: "tip", hidden: true });
  const names = h("ul", { class: "finder-list" }), count = h("p", { class: "finder-count", role: "status" });
  const pick = h("select", { id: "finder-region", change: () => { goTo(pick.value); } },
    h("option", { value: "" }, t("Todo Chile", "All of Chile")), regions.map((r) => h("option", { value: r.name }, `${r.name} (${num(r.dots.length)})`)));
  const closer = h("button", { "aria-label": t("Acercar", "Zoom in"), click: () => zoom(2) }, "+");
  const farther = h("button", { "aria-label": t("Alejar", "Zoom out"), click: () => zoom(0.5) }, "−");
  const box = h("div", { class: "finder-box" }, svg, tip, h("div", { class: "finder-zoom" }, closer, farther));

  const px = (d: { x: number; y: number }): [number, number] => [(d.x - view.x) * view.k + w / 2, (d.y - view.y) * view.k + tall / 2];
  const radius = (p: Plant) => Math.max(2.5, 0.5 * Math.sqrt(p.mw)) * Math.min(2, (view.k / floor) ** 0.25);
  function fit(set: { x: number; y: number }[]): View {
    const [x0, x1, y0, y1] = [Math.min(...set.map((d) => d.x)), Math.max(...set.map((d) => d.x)), Math.min(...set.map((d) => d.y)), Math.max(...set.map((d) => d.y))];
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(CLOSEST / 4, (w - 70) / (x1 - x0 || 1e-9), (tall - 60) / (y1 - y0 || 1e-9)) };
  }
  function goTo(region: string) {
    pick.value = region;
    set(fit(regions.find((r) => r.name === region)?.dots ?? dots));
  }
  function set(v: View) {
    const [x0, x1] = [Math.min(...dots.map((d) => d.x)), Math.max(...dots.map((d) => d.x))], [y0, y1] = [Math.min(...dots.map((d) => d.y)), Math.max(...dots.map((d) => d.y))];
    view = { k: Math.min(CLOSEST, Math.max(floor, v.k)), x: Math.min(x1, Math.max(x0, v.x)), y: Math.min(y1, Math.max(y0, v.y)) };
    if (SERVER) return draw();
    try { sessionStorage.setItem(KEPT, JSON.stringify({ view, region: pick.value } satisfies Kept)); } catch { /* private window */ }
    light(-1);
    cancelAnimationFrame(frame);
    if (svg.childElementCount) frame = requestAnimationFrame(draw);
    else draw();      // the first time at once, so the box is never seen empty
  }
  /** Zoom that leaves the given point of the map where it is. */
  function zoom(by: number, at: [number, number] = [w / 2, tall / 2]) {
    const k = Math.min(CLOSEST, Math.max(floor, view.k * by)), pull = 1 / view.k - 1 / k;
    set({ k, x: view.x + (at[0] - w / 2) * pull, y: view.y + (at[1] - tall / 2) * pull });
  }

  function draw() {
    const inside = (d: Dot) => { const [x, y] = px(d); return x >= 0 && x <= w && y >= 0 && y <= tall; };
    const seen = dots.filter(inside);
    const labels: SVGElement[] = [], taken: [number, number, number, number][] = [];
    const groups = (view.k < floor * 3 ? regions : communes).map((g) => ({ name: g.name, dots: g.dots.filter(inside) })).filter((g) => g.dots.length)
      .sort((a, b) => b.dots.reduce((v, d) => v + d.p.mw, 0) - a.dots.reduce((v, d) => v + d.p.mw, 0));
    for (const g of groups) {
      const wide = g.name.length * 6.6 + 6, [mx, my] = px({ x: mean(g.dots, "x"), y: mean(g.dots, "y") });
      const x = Math.min(w - wide / 2 - 4, Math.max(wide / 2 + 4, view.k < floor * 3 ? mx + wide / 2 + 26 : mx)), y = Math.max(14, view.k < floor * 3 ? my + 4 : my - 14);
      if (taken.some(([a, b, c, e]) => x - wide / 2 < c && x + wide / 2 > a && y - 13 < e && y + 4 > b)) continue;
      taken.push([x - wide / 2, y - 13, x + wide / 2, y + 4]);
      labels.push(s("text", { class: "finder-name", x: x.toFixed(1), y: y.toFixed(1), "text-anchor": "middle" }, g.name));
      if (labels.length === 16) break;
    }
    const mine = seen.find((d) => d.p.id === current);
    svg.replaceChildren(
      ...land.map((o) => s("path", { class: "land", d: `M${o.map(([x, y]) => px({ x, y }).map((v) => v.toFixed(1)).join(" ")).join("L")}Z` })),
      ...seen.map((d) => { const [x, y] = px(d); return s("circle", { class: "plant", "data-id": d.p.id, cx: x.toFixed(1), cy: y.toFixed(1), r: radius(d.p).toFixed(1), fill: d.p.in_registry ? "var(--registry)" : "var(--muted)" }); }),
      ...(mine ? [s("circle", { class: "outline", cx: px(mine)[0], cy: px(mine)[1], r: radius(mine.p) + 3 })] : []), ...labels);
    const listed = [...seen].sort((a, b) => b.p.mw - a.p.mw);
    count.textContent = listed.length > SHOWN
      ? t(`${num(listed.length)} centrales a la vista; aquí, las ${SHOWN} más grandes. Acérquese para ver las demás.`, `${num(listed.length)} plants in view; these are the ${SHOWN} largest. Zoom in to see the others.`)
      : listed.length === 1 ? t("1 central a la vista", "1 plant in view") : t(`${num(listed.length)} centrales a la vista`, `${num(listed.length)} plants in view`);
    names.replaceChildren(...listed.slice(0, SHOWN).map((d) => {
      const i = dots.indexOf(d);
      return h("li", {}, h("a", { href: url("planta", d.p.id), "aria-current": d.p.id === current ? "true" : null,
        pointerenter: () => light(i), pointerleave: () => light(-1), focus: () => light(i), blur: () => light(-1) },
      d.p.name, h("small", {}, `${d.p.commune}, ${num(d.p.mw, 1)} MW`)));
    }));
    if (SERVER) return;
    names.scrollTop = 0;
    closer.disabled = view.k >= CLOSEST;
    farther.disabled = view.k <= floor * 1.001;
    // With the whole country in view there is nowhere to drag to, so one finger keeps scrolling the page
    svg.style.touchAction = farther.disabled ? "pan-y" : "none";
  }
  function light(i: number) {
    lit = i;
    svg.querySelector(".mark")?.remove();
    tip.hidden = i < 0;
    svg.classList.toggle("over", i >= 0);
    if (i < 0) return;
    const { p } = dots[i], [x, y] = px(dots[i]);
    svg.append(s("g", { class: "mark" }, s("circle", { class: "outline", cx: x, cy: y, r: radius(p) + 3 })));
    tip.replaceChildren(h("strong", {}, p.name), h("div", {}, `${p.commune}, ${num(p.mw, 1)} MW`));
    tip.style.left = `${Math.max(0, x + 14 + tip.offsetWidth <= w ? x + 14 : Math.min(x - 14 - tip.offsetWidth, w - tip.offsetWidth))}px`;
    tip.style.top = `${Math.max(0, Math.min(y - 20, tall - tip.offsetHeight))}px`;
  }
  function hit([x, y]: [number, number]) {
    let best = -1, least = REACH;
    for (let i = dots.length - 1; i >= 0; i--) {            // on a tie, the one drawn on top
      const [a, b] = px(dots[i]), d = Math.max(0, Math.hypot(a - x, b - y) - radius(dots[i].p));
      if (d < least) { least = d; best = i; }
    }
    return best;
  }

  const down = new Map<number, [number, number]>();
  let moved = 0, before = -1;
  const at = (e: MouseEvent): [number, number] => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  svg.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    if (!down.size) { moved = 0; before = lit; }
    down.set(e.pointerId, at(e));
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    const now = at(e), was = down.get(e.pointerId);
    if (!was) { if (e.pointerType === "mouse") { const i = hit(now); if (i !== lit) light(i); } return; }
    if (down.size === 1) {
      moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
      if (moved > 5) { down.set(e.pointerId, now); set({ ...view, x: view.x - (now[0] - was[0]) / view.k, y: view.y - (now[1] - was[1]) / view.k }); }
    } else if (down.size === 2) {
      moved = 99;
      const old = spread();
      down.set(e.pointerId, now);
      const [a, b] = [...down.values()];
      zoom(spread() / old, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
  });
  const lift = (e: PointerEvent) => {
    if (!down.delete(e.pointerId) || e.type === "pointercancel" || down.size || moved > 5) return;
    const i = hit(at(e));
    // The mouse has already shown the name; a finger sees it with the first tap and opens with the second
    if (i >= 0 && (e.pointerType === "mouse" || i === before)) location.href = url("planta", dots[i].p.id);
    else light(i);
  };
  svg.addEventListener("pointerup", lift);
  svg.addEventListener("pointercancel", lift);
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !down.size) light(-1); });
  svg.addEventListener("dblclick", (e) => zoom(2, at(e)));
  // The plain wheel scrolls the page; with Ctrl or Cmd, or a pinch on the trackpad, it zooms
  svg.addEventListener("wheel", (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) / 100), at(e)); } }, { passive: false });
  svg.addEventListener("keydown", (e) => {
    const go = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (go) { e.preventDefault(); set({ ...view, x: view.x + go[0] * w / 5 / view.k, y: view.y + go[1] * tall / 5 / view.k }); }
    else if (e.key === "+" || e.key === "=") zoom(2);
    else if (e.key === "-") zoom(0.5);
  });
  if (SERVER) {
    w = 432; tall = 576;
    svg.setAttribute("viewBox", `0 0 ${w} ${tall}`);
    floor = fit(dots).k;
    set(fit(dots));
  } else new ResizeObserver(() => {
    const [a, b] = [svg.clientWidth, svg.clientHeight];
    if (!a || !b || (a === w && b === tall)) return;
    w = a; tall = b;
    floor = fit(dots).k;
    if (view.k) set(view);
    else {
      const last = kept();
      if (last) { pick.value = last.region; set(last.view); } else goTo("");
    }
  }).observe(svg);

  return h("section", { id: "finder" }, h("header", {}, h("h2", {}, t("Buscar en el mapa", "Search on the map")),
      h("div", {}, h("label", { for: "finder-region" }, t("Región", "Region")), pick)),
    h("p", { class: "note" }, t("Elija una región o acérquese, y luego elija un punto o un nombre. El tamaño es la capacidad de la central. ", "Choose a region or zoom in, then choose a dot or a name. Size is the capacity of the plant. "),
      h("i", { class: "key-dot", style: "background:var(--registry)" }), t(" Figura en el registro oficial. ", " In the official registry. "), h("i", { class: "key-dot", style: "background:var(--muted)" }), t(" No figura.", " Not in it.")),
    h("div", { class: "finder" }, box, h("div", { class: "finder-side" }, count, names)));
}

function mean(set: { x: number; y: number }[], axis: "x" | "y") { return set.reduce((a, d) => a + d[axis], 0) / set.length; }
