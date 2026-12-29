import { badge } from "./overview";
import { deep, isTechnical, onDepth, onView } from "./depth";
import { chart, column, linePath, scale, table, ticks, yAxis } from "./chart";
import { busbar, dayName, h, monthName, num, range, s, SERVER, t, type Child } from "./dom";
import { slug, url } from "./links";
import { finder } from "./finder";
import { satellite } from "./sky";
import { around } from "./around";
import { hourly, overview, plantMonths, plants, positions, surroundings, STATUS, WHY, type Band, type Hourly, type Plant, type PlantMonth } from "./data";

const fold = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const SHOWN = 50;   // rows of the search list; typing narrows it
const place = (p: Plant) => `${p.commune}, ${p.region}`;
const MWH = (v: number | null) => (v == null ? t("sin estimación", "no estimate") : `${num(v, 2)} MWh`);

/** Text with the searched words marked. Accents are ignored, so positions are found letter by letter. */
function marked(text: string, words: string[]): Child[] {
  const letters = [...text.normalize("NFC")], plain = letters.map(fold), on = letters.map(() => false), whole = plain.join("");
  if (whole.length !== letters.length) return [text];
  for (const w of words) for (let i = whole.indexOf(w); i >= 0; i = whole.indexOf(w, i + 1)) on.fill(true, i, i + w.length);
  const parts: Child[] = [];
  for (let i = 0, j = 0; i < letters.length; i = j) {
    while (j < letters.length && on[j] === on[i]) j++;
    const piece = letters.slice(i, j).join("");
    parts.push(on[i] ? h("mark", {}, piece) : piece);
  }
  return parts;
}
/** Best first: words that start a word of the name, then words inside it, then those of the place or the owner. */
const rank = (p: Plant, words: string[]) => {
  const name = fold(p.name);
  return words.reduce((a, w) => a + (` ${name.replace(/[^a-z0-9]+/g, " ")}`.includes(` ${w}`) ? 0 : name.includes(w) ? 1 : 2), 0);
};

/** Search box with a list, one tab stop: type to filter, arrows and Enter to choose. */
function picker(all: Plant[], current: Plant) {
  let shown: Plant[] = [], active = -1;
  const list = h("ul", { id: "plant-list", role: "listbox", hidden: true, "aria-label": t("Centrales", "Plants") });
  const input = h("input", {
    id: "plant-search", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-expanded": "false",
    "aria-controls": "plant-list", "aria-autocomplete": "list", value: current.name,
    focus: () => { input.select(); open(""); }, input: () => open(input.value), blur: close,
    keydown: (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "Enter" && shown[active]) choose(shown[active]);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) open("");
        activate((active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % (shown.length || 1));
      }
    },
  });
  const choose = (p: Plant) => { close(); location.href = url("planta", p.id); };
  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    input.value = current.name;
  }
  function activate(i: number) {
    active = i;
    [...list.children].forEach((x, j) => x.setAttribute("aria-selected", String(i === j)));
    list.children[i]?.scrollIntoView({ block: "nearest" });
    if (shown[i]) input.setAttribute("aria-activedescendant", `plant-${shown[i].id}`);
  }
  function open(q: string) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    const found = all.filter((p) => words.every((w) => fold(`${p.name} ${place(p)} ${p.owner}`).includes(w)));
    if (words.length) found.sort((a, b) => rank(a, words) - rank(b, words));      // stable: ties keep the order by name
    shown = found.slice(0, SHOWN);
    list.replaceChildren(...shown.map((p) => h("li", {
      id: `plant-${p.id}`, role: "option", "aria-selected": "false",
      pointerdown: (e: Event) => e.preventDefault(), click: () => choose(p),
    }, h("span", {}, marked(p.name, words), h("small", {}, marked(place(p), words), `, ${num(p.mw, 1)} MW`,
      // Why it is here, when neither the name nor the place says it
      words.some((w) => !fold(`${p.name} ${place(p)}`).includes(w)) && [". ", marked(p.owner, words)])), badge(p.pass))));
    if (found.length > SHOWN) list.append(h("li", { class: "empty" }, t(`Y ${num(found.length - SHOWN)} más: siga escribiendo`, `${num(found.length - SHOWN)} more: keep typing`)));
    if (!shown.length) list.append(h("li", { class: "empty" }, t("Ninguna central coincide", "No plant matches")));
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    active = -1;
    activate(q ? 0 : shown.findIndex((p) => p.id === current.id));
  }
  return h("div", { class: "picker" }, h("label", { for: "plant-search" }, t(`Central: busque entre ${all.length} por nombre, comuna, región o dueño`, `Plant: search ${all.length} by name, commune, region or owner`)), input, list);
}

function score(p: Plant, L: { rmse: number; mae: number; bias: number }) {
  const row = (name: string, v: number, lim: number, sign: string): Child[] => {
    const ok = Math.abs(v) <= lim;
    return [name, h("span", {}, h("span", { class: ok ? "ok" : "no", role: "img", "aria-label": ok ? t("cumple", "met") : t("no cumple", "not met") }, ok ? "✓" : "✕"), ` ${num(v, 1)} %`), `${sign} ${num(lim)} %`];
  };
  return h("section", { class: "score" },
    h("header", {}, h("h2", {}, t("Error de la estimación en esta central", "Estimation error at this plant")), badge(p.pass)),
    h("p", {}, p.pass
      ? t(`En ${num(p.hours)} horas sin restricción, la estimación reproduce la inyección dentro de los límites de la prueba 1.`,
          `In ${num(p.hours)} unrestricted hours the estimate reproduces injection within the limits of test 1.`)
      : t(`En ${num(p.hours)} horas sin restricción, el error supera los límites de la prueba 1. Lea sus brechas con reserva: pueden ser error del modelo.`,
          `In ${num(p.hours)} unrestricted hours the error exceeds the limits of test 1. Read its gaps with caution: they may be model error.`)),
    table(t("Error, % de la capacidad", "Error, % of capacity"), [t("% de la capacidad", "% of capacity"), t("Error", "Error"), t("Límite", "Limit")],
      [row("RMSE", p.rmse, L.rmse, "≤"), row("MAE", p.mae, L.mae, "≤"), row(t("Sesgo", "Bias"), p.bias, L.bias, "±")]));
}

/** The day in one sentence and one bar, before the chart. Silent when the comparison means nothing. */
function dayPlain(d: Hourly, day: string, storage: boolean): Child {
  const at = (+day.slice(8) - 1) * 24, cut = (c: (number | null)[]) => c.slice(at, at + 24), status = cut(d.status);
  const inj = cut(d.inj), av = cut(d.av), sum = (c: (number | null)[]) => c.reduce<number>((a, v) => a + (v ?? 0), 0);
  const known = sum(inj.map((v, i) => (av[i] == null ? null : v))), could = sum(av);
  if (storage || status.includes(1) || status.includes(2) || !(could > 0)) return false;
  const got = Math.max(0, Math.round((known / could) * 100));
  const text = got > 103 ? t("Ese día inyectó algo más de lo que estimamos: el cálculo se quedó corto.", "That day it injected slightly more than we estimate: the calculation fell short.")
    : got >= 97 ? t("Ese día inyectó casi toda la energía disponible estimada.", "That day it injected almost all of the estimated available energy.")
    : t(`Ese día inyectó unas ${got} de cada 100 partes de la energía disponible estimada.`, `That day it injected about ${got} of every 100 parts of the estimated available energy.`);
  return h("div", { class: "day-plain" }, h("p", { class: "lead" }, h("strong", {}, text)),
    onView(h("div", { class: "fill", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(100, got)}%` }))));
}

function dayChart(d: Hourly, day: string, inRegistry: boolean, technical: boolean) {
  const at = (+day.slice(8) - 1) * 24, cut = (c: (number | null)[]) => c.slice(at, at + 24);
  const [inj, av, lo, hi, reg, price, status, ord, say, why] = [d.inj, d.av, d.lo, d.hi, d.reg, d.price, d.status, d.ord, d.say, d.why].map(cut);
  const ordered = technical && ord.some((v) => v != null);
  if (inj.every((v) => v == null)) return h("p", { class: "empty" }, t("No hay datos para este día.", "No data for this day."));
  const max = (...c: (number | null)[][]) => Math.max(0, ...c.flat().map((v) => v ?? 0));
  const sum = (c: (number | null)[]) => c.reduce<number>((a, v) => a + (v ?? 0), 0);
  const label = (i: number) => (status[i] == null ? t("Sin datos", "No data") : t(...STATUS[status[i]!]));
  const usd = (v: number | null) => (v == null ? "–" : `${num(v, 1)} USD/MWh`);
  const bandText = (i: number) => (av[i] == null ? "" : ` (${num(lo[i], 2)} – ${num(hi[i], 2)})`);
  const hour = (i: number) => `${String(i).padStart(2, "0")}:00–${String(i + 1).padStart(2, "0")}:00`;
  const regText = (i: number) => (reg[i] == null ? t("no figura", "not listed") : MWH(reg[i]));
  const reason = (i: number) => (why[i] == null ? "–" : t(...WHY[why[i]!]));
  const outage = status.includes(1), partial = status.includes(2);
  return chart({
    title: dayName(day),
    note: [technical ? t("Arriba, energía por hora (MWh). Abajo, precio de la barra (USD/MWh).", "Top, energy per hour (MWh). Bottom, busbar price (USD/MWh).")
        : t("Energía por hora, en MWh. El espacio entre las dos líneas es la diferencia entre lo que estimamos disponible y lo inyectado. Al abrir todo el detalle técnico se ven también el precio y las órdenes.", "Energy per hour, in MWh. The space between the two lines is the difference between what we estimate was available and what was injected. Opening all the technical detail also shows the price and the orders."),
      outage && h("strong", {}, " ", t("La central no inyectó en todo el día: se trata como indisponibilidad, no como brecha.", "The plant did not inject all day: treated as an outage, not as a gap.")),
      partial && h("strong", {}, " ", t("La central operaba con parte de su capacidad: el día queda fuera de las brechas.", "The plant was running on part of its capacity: the day is left out of the gaps."))],
    legend: [{ color: "var(--available)", label: t("Disponible estimada", "Estimated available"), kind: "line" },
             { color: "var(--available)", label: t("Banda 5–95 %", "5–95 % band"), kind: "band" },
             { color: "var(--injected)", label: t("Inyectada", "Injected"), kind: "line" },
             ...(inRegistry ? [{ color: "var(--registry)", label: t("Registro de reducción", "Curtailment registry"), kind: "bar" as const }] : []),
             ...(ordered ? [{ color: "var(--order)", label: t("Orden de despacho", "Dispatch order"), kind: "line" as const },
                            { color: "var(--stated)", label: t("Disponible según la orden", "Available, per the order"), kind: "line" as const }] : []),
             ...(technical ? [{ color: "var(--ink)", label: t("Precio", "Price"), kind: "line" as const }] : [])],
    height: technical ? 420 : 300, count: 24, start: 12,
    draw(w) {
      const x0 = 44, slot = (w - x0) / 24, x = (i: number) => x0 + slot * (i + 0.5);
      const te = ticks(0, max(hi, av, inj, reg, ...(technical ? [ord, say] : []))), tp = ticks(Math.min(0, ...price.map((v) => v ?? 0)), Math.max(1, max(price)), 2);
      const y = scale(0, te.at(-1)!, 260, 12), yp = scale(tp[0], tp.at(-1)!, 390, 305);
      const pts = (c: (number | null)[], f: (v: number) => number) => c.map((v, i) => (v == null ? null : ([x(i), f(v)] as const)));
      const known = [...av.keys()].filter((i) => av[i] != null);
      const area = known.length ? `M${known.map((i) => `${x(i)} ${y(hi[i]!)}`).join("L")}L${known.reverse().map((i) => `${x(i)} ${y(lo[i]!)}`).join("L")}Z` : "";
      const every = w < 560 ? 4 : 2, digits = te[1] < 1 ? 1 : 0;
      return {
        body: [
          ...yAxis(te, y, x0, w, (v) => num(v, digits || (v % 1 ? 1 : 0))), ...(technical ? yAxis(tp, yp, x0, w, (v) => num(v)) : []),
          ...reg.flatMap((v, i) => (v ? [column(x(i) - Math.min(20, slot - 2) / 2, Math.min(20, slot - 2), y(0), y(v), "var(--registry)")] : [])),
          s("path", { class: "area", d: area, fill: "var(--available)" }),
          s("path", { class: "line", d: linePath(pts(av, y)), stroke: "var(--available)" }),
          s("path", { class: "line", d: linePath(pts(inj, y)), stroke: "var(--injected)" }),
          ...(technical ? [
            s("path", { class: "line dash", d: linePath(pts(say, y)), stroke: "var(--stated)" }),
            s("path", { class: "line dash", d: linePath(pts(ord, y)), stroke: "var(--order)" }),
            s("path", { class: "line", d: linePath(pts(price, yp)), stroke: "var(--ink)" })] : []),
          ...Array.from({ length: 24 }, (_, i) => i).filter((i) => i % every === 0).map((i) =>
            s("text", { class: "tick", x: x0 + slot * i, y: technical ? 410 : 282, "text-anchor": i ? "middle" : "start" }, `${i} h`)),
        ],
        hit: (px) => (px < x0 - 10 ? -1 : Math.max(0, Math.min(23, Math.floor((px - x0) / slot)))),
        mark: (i) => ({ x: x(i), y: 40, el: s("g", {}, s("line", { class: "cross", x1: x(i), x2: x(i), y1: 12, y2: technical ? 390 : 260 }),
          ...([[av, y, "available"], [inj, y, "injected"], [price, yp, "ink"]] as const).map(([c, f, k]) =>
            c[i] == null || (k === "ink" && !technical) ? null : s("circle", { class: "dot", cx: x(i), cy: f(c[i]!), r: 4, fill: `var(--${k})` }))) }),
      };
    },
    tip: (i) => ({ head: `${hour(i)}. ${label(i)}`, rows: [
      { color: "var(--available)", label: t("Disponible", "Available"), value: MWH(av[i]) + bandText(i) },
      { color: "var(--injected)", label: t("Inyectada", "Injected"), value: inj[i] == null ? "–" : MWH(inj[i]) },
      { color: "var(--registry)", label: t("Registro", "Registry"), value: regText(i) },
      ...(!technical || ord[i] == null ? [] : [{ color: "var(--order)", label: t("Orden", "Order"), value: `${num(ord[i], 1)} MW` },
                                 { color: "var(--stated)", label: t("Disponible según la orden", "Available, per the order"), value: `${num(say[i], 1)} MW` },
                                 { label: t("Motivo de la orden", "Reason of the order"), value: reason(i) }]),
      ...(technical ? [{ color: "var(--ink)", label: t("Precio", "Price"), value: usd(price[i]) }] : [])] }),
    footer: h("p", { class: "totals" }, t("Total del día: ", "Day total: "),
      h("strong", {}, `${num(sum(inj), 1)} MWh`), t(" inyectados; ", " injected; "),
      av.every((v) => v == null) ? t("sin estimación de energía disponible", "no estimate of available energy")
        : [h("strong", {}, `${num(sum(av), 1)} MWh`), ` ${t("disponibles", "available")} (${range(num(sum(lo), 1), num(sum(hi), 1))})`],
      inRegistry && ["; ", h("strong", {}, `${num(sum(reg), 1)} MWh`), t(" en el registro", " in the registry")], "."),
    table: {
      head: [t("Hora", "Hour"), t("Clase", "Class"), t("Disponible, MWh (banda)", "Available, MWh (band)"), t("Inyectada, MWh", "Injected, MWh"), t("Registro, MWh", "Registry, MWh"), t("Orden, MW", "Order, MW"), t("Disponible según la orden, MW", "Available per the order, MW"), t("Precio, USD/MWh", "Price, USD/MWh"), t("Motivo de la orden", "Reason of the order")],
      rows: inj.map((_, i) => [hour(i), label(i), num(av[i], 2) + bandText(i), num(inj[i], 2), num(reg[i], 2), num(ord[i], 1), num(say[i], 1), num(price[i], 1), reason(i)]),
    },
  });
}

function monthsTable(p: Plant, months: Record<string, PlantMonth>, go: (m: string) => void) {
  const band = (b: Band, hours: number) => (hours ? [h("b", {}, num(b.gap)), ` (${range(num(b.low), num(b.high))})`] : "–");
  return h("section", {}, h("h2", {}, t("Mes a mes", "Month by month")),
    h("p", { class: "note" }, t("MWh. Brecha es energía disponible estimada menos inyectada, sin corregir por el sesgo de la central, con su banda. El registro de días sin inyección queda fuera de esta tabla. Elija un mes para verlo día a día.",
      "MWh. Gap is estimated available energy minus injected, not corrected for the plant's bias, with its band. Registry entries on days without output are left out of this table. Choose a month to see it day by day.")),
    table(t("Mes a mes, MWh", "Month by month, MWh"),
      [t("Mes", "Month"), t("Inyectada", "Injected"), t("Registro en horas comparadas", "Registry in compared hours"), t("Brecha en horas con registro", "Gap in hours with registry entry"),
       t("Brecha a precio cero, sin registro", "Gap at zero price, no entry"), t("Horas excluidas", "Hours left out")],
      Object.entries(months).map(([m, x]) => [h("button", { class: "link", click: () => go(m) }, monthName(m)), num(x.injected),
        p.in_registry ? num(x.registry) : t("no figura", "not listed"), band(x.with, x.registry_hours), band(x.without, x.zero_hours), num(x.excluded_hours)])));
}

/** Every plant as a link, by region from north to south, so that each one can be reached without searching. */
function directory(all: Plant[]) {
  const regions = [...new Set(all.map((p) => p.region))].map((name) => ({ name, rows: all.filter((p) => p.region === name) }));
  const north = (rows: Plant[]) => rows.reduce((a, p) => a + p.lat, 0) / rows.length;
  return h("section", { id: "directory" }, h("h2", {}, t("Todas las centrales, por región", "Every plant, by region")),
    regions.sort((a, b) => north(b.rows) - north(a.rows)).map((r) => h("details", {}, h("summary", {}, `${r.name} (${num(r.rows.length)})`),
      h("ul", { class: "finder-list whole" }, r.rows.map((p) => h("li", {}, h("a", { href: url("planta", p.id) }, p.name, h("small", {}, `${p.commune}, ${num(p.mw, 1)} MW`))))))));
}

export async function plantView(id?: string): Promise<Child[]> {
  const askedDay = SERVER ? null : new URLSearchParams(location.search).get("dia");
  const [o, all] = await Promise.all([overview(), plants()]);
  const usable = all.filter((p) => p.pass && !p.storage);
  const p = id ? all.find((x) => x.id === +id) : (usable.length ? usable : all).reduce((a, b) => (b.registry > a.registry ? b : a));
  if (!p) return [h("h1", {}, t("Central no encontrada", "Plant not found")), h("p", {}, h("a", { href: url("planta") }, t("Volver al explorador", "Back to the explorer")))];
  // The satellite view is an extra: without its file the page still works
  const [months, zones, sites] = await Promise.all([plantMonths(p.id), positions().catch(() => ({})), surroundings().catch(() => null)]), keys = Object.keys(months);
  const first = `${keys[0]}-01`, lastDay = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
  const last = `${keys.at(-1)}-${lastDay(keys.at(-1)!)}`;
  const zone = Object.values(zones).find((z) => z.plants[p.id]), spot = zone?.plants[p.id];
  const slot = h("div", { class: "slot", "aria-busy": "true" });
  let day = askedDay && /^\d{4}-\d\d-\d\d$/.test(askedDay) && askedDay >= first && askedDay <= last ? askedDay : last;

  const date = h("input", { id: "day", type: "date", min: first, max: last, change: () => { if (date.value >= first && date.value <= last) show(date.value); else date.value = day; } });
  const move = (n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); show(d.toISOString().slice(0, 10)); };
  const prev = h("button", { click: () => move(-1), "aria-label": t("Día anterior", "Previous day") }, "←");
  const next = h("button", { click: () => move(1), "aria-label": t("Día siguiente", "Next day") }, "→");

  async function show(d: string, updateUrl = true) {
    day = date.value = d;
    prev.disabled = d <= first;
    next.disabled = d >= last;
    if (updateUrl) history.replaceState(null, "", `${url("planta", p!.id)}?dia=${d}`);
    slot.setAttribute("aria-busy", "true");
    try {
      const x = months[d.slice(0, 7)] ? await hourly(p!, d.slice(0, 7)) : null;
      if (day !== d) return; // a later choice won
      const wasOpen = slot.querySelector("details")?.open;
      slot.replaceChildren(...(x ? [dayPlain(x, d, p!.storage), dayChart(x, d, p!.in_registry, isTechnical())].filter((e): e is Node => e instanceof Node) : [ h("p", { class: "empty" }, t("No hay datos para este mes.", "No data for this month."))]));
      if (wasOpen) slot.querySelector("details")!.open = true;
    } catch {
      if (day === d) slot.replaceChildren(h("p", { class: "empty" }, t("No se pudieron cargar los datos. ", "The data could not be loaded. "), h("button", { click: () => show(d) }, t("Reintentar", "Try again"))));
    }
    if (day === d) slot.removeAttribute("aria-busy");
  }
  // The map comes open when no plant was asked for, and on demand otherwise
  let map = id ? null : finder(all, zones, p.id);
  const placed = all.some((x) => Object.values(zones).some((z) => z.plants[x.id]));
  const toggle = placed && h("button", { id: "finder-open", "aria-expanded": String(!id), "aria-controls": "finder", click: () => {
    if (map) map.hidden = !map.hidden;
    else if ((map = finder(all, zones, p.id))) head.before(map);
    (toggle as HTMLElement).setAttribute("aria-expanded", String(!map?.hidden));
    if (!map?.hidden) map?.scrollIntoView({ block: "start" });
  } }, t("Buscar en el mapa", "Search on the map"));
  const drawn = show(day, false);
  if (SERVER) await drawn;
  onDepth(() => void show(day, false));

  const head = h("div", { class: "plant-head" }, h(id ? "h1" : "h2", { class: "h2" }, p.name),
      h("p", {}, `${place(p)}. ${num(p.mw, 1)} MW ${t("netos", "net")}, ${p.mount === "tracker" ? t("con seguidor solar", "with solar tracker") : t("estructura fija", "fixed mount")}. ${t("Propietario", "Owner")}: ${p.owner.replace(/\.$/, "")}. `,
        p.busbar && [t("Precio medido en ", "Price taken at "), h("a", { href: url("emplazamiento", slug(p.busbar)) }, busbar(p.busbar)), "."]),
      p.understated && h("p", { class: "banner" }, t("Esta central estuvo limitada casi siempre y nunca mostró su capacidad completa. La estimación es un mínimo y no entra en los totales.",
        "This plant was limited almost always and never showed its full capacity. The estimate is a lower bound and is left out of the totals.")),
      zone?.pending.includes(p.id) && h("p", { class: "banner" }, t("Corregimos la ubicación de esta central. La energía disponible y las brechas que se muestran aún se calcularon con la ubicación anterior, la del catálogo; se actualizarán al recalcular el modelo.",
        "We corrected the position of this plant. The available energy and the gaps shown were still computed with the earlier position, the one in the catalogue; they will be updated when the model is run again.")),
      p.storage && h("p", { class: "banner" }, t("Esta central tiene baterías: parte de la energía se inyecta en otra hora, así que la brecha horaria no se puede leer directamente y no entra en los totales.",
        "This plant has storage: part of its energy is injected at another hour, so its hourly gap cannot be read directly and is left out of the totals.")),
      !p.in_registry && h("p", { class: "banner" }, t("Esta central no figura en el registro oficial de reducciones.", "This plant does not appear in the official curtailment registry.")));
  return [
    // On the page of a plant its name is the main heading; the look does not change
    h("div", { class: "hero" }, h(id ? "p" : "h1", { class: "h1" }, t("Explorador de centrales solares", "Plant explorer")),
      h("div", { class: "filters" }, picker(all, p), toggle,
        h("div", {}, h("label", { for: "day" }, t("Día", "Day")), h("div", { class: "day" }, prev, date, next)))),
    map,
    head,
    slot,
    spot && satellite(p, spot, zone!.corrected.includes(p.id)),
    spot && sites?.[p.id] && around(sites[p.id], spot[0]),
    deep(t("error de la estimación en esta central y tabla mes a mes", "estimation error at this plant and month-by-month table"),
      score(p, o.limits),
      monthsTable(p, months, (m) => { show(`${m}-01`); date.focus(); slot.scrollIntoView({ block: "start" }); })),
    !id && directory(all),
  ];
}
