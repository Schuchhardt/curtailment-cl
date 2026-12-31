/** What each page says in plain sentences, with its figures taken from the data. The server shows it at the end of the page, and
 * writes it as Markdown for assistants and search engines. Rule of the project: until the four gates pass, a difference is a gap, not curtailment. */
import { historyData, overview, plantMonths, plants, positions, research, siting, studyNote, STATUS, WHY, type Overview, type Plant } from "./data";
import { busbar, gwh, monthName, num, pct, range, t } from "./dom";
import { slug, url, type Key } from "./links";
import { fromNode, mdTable } from "./markdown";
import { methodView } from "./method";
import { gateAnswers, gatesChanged, gatesIntro } from "./simple";

export const REPO = "https://github.com/Schuchhardt/vertimiento-cl", RELEASES = `${REPO}/releases`;
const OPERATOR = "Coordinador Eléctrico Nacional";
const sum = <T>(rows: T[], f: (x: T) => number) => rows.reduce((a, x) => a + f(x), 0);
const link = (text: string, key: Key, arg?: string | number) => `[${text}](${url(key, arg)})`;
const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join("\n\n");
const list = (rows: (string | false | null | undefined)[]) => rows.filter(Boolean).map((r) => `- ${r}`).join("\n");
const and = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} ${t("y", "and")} ${x.at(-1)}`);
const name = (p: Plant) => p.name.replace(/\s+/g, " ").trim();
export const period = (o: Overview) => range(monthName(o.months[0]), monthName(o.months.at(-1)!));
const passed = (o: Overview) => Object.values(o.gates).filter((g) => g.pass).length;
export const caveat = (o: Overview) => (passed(o) === 4
  ? t("Las cuatro pruebas de validación pasan. Cada cifra calculada se lee con su banda.", "All four validation tests pass. Every calculated figure is read with its band.")
  : t(`Pasan ${passed(o)} de 4 pruebas de validación. Por eso la diferencia entre energía disponible e inyectada se informa como una brecha no explicada, no como vertimiento.`, `${passed(o)} of 4 validation tests pass. That is why the difference between available and injected energy is reported as an unexplained gap, not as curtailment.`));

/** "región de Atacama", with the article that each name takes. */
export function regionName(r: string) {
  if (r === "Metropolitana") return t("Región Metropolitana", "Santiago Metropolitan Region");
  const es = ["Maule", "Biobío"].includes(r) ? `del ${r}` : r === "Araucanía" ? "de La Araucanía" : `de ${r}`;
  return t(`región ${es}`, `${r} Region`);
}
export const regionSlug = (r: string) => slug(r.normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, ""));
export async function regions() {
  const all = await plants();
  return [...new Set(all.map((p) => p.region))].map((r) => {
    const rows = all.filter((p) => p.region === r).sort((a, b) => b.mw - a.mw);
    return { name: r, slug: regionSlug(r), rows, mw: sum(rows, (p) => p.mw), registry: sum(rows, (p) => p.registry), listed: rows.filter((p) => p.in_registry).length, lat: sum(rows, (p) => p.lat) / rows.length };
  }).sort((a, b) => b.lat - a.lat);
}
const regionTable = async () => mdTable([t("Región", "Region"), t("Centrales", "Plants"), "MW", t("Reducciones en el registro oficial, GWh", "Reductions in the official registry, GWh")],
  (await regions()).map((r) => [link(r.name, "regiones", r.slug), num(r.rows.length), num(r.mw), num(r.registry / 1e3, 1)]));
const plantRows = (rows: Plant[]) => mdTable([t("Central", "Plant"), t("Comuna", "Commune"), "MW", t("Registro oficial, GWh", "Official registry, GWh"), t("Error medio, % de la capacidad", "Mean error, % of capacity")],
  rows.map((p) => [link(name(p), "planta", p.id), p.commune, num(p.mw, 1), p.in_registry ? num(p.registry / 1e3, 1) : t("no figura", "not listed"), num(p.mae, 1)]));

function reasons(o: Overview) {
  const c = o.congestion?.registry.causes;
  if (!c) return null;
  const all = sum(Object.values(c), (x) => x.registry_gwh), of = (k: string) => pct((c[k]?.registry_gwh ?? 0) / all);
  return all > 0 && t(`De la energía anotada en las centrales comparables cuya hora tiene una orden con motivo, un ${of("system")} corresponde a sobra de energía en todo el sistema y un ${of("line")} a una línea o subestación al límite. El motivo es el que indica el ${OPERATOR} en cada orden de despacho.`,
    `Of the energy recorded at comparable plants in hours that have an order with a reason, ${of("system")} is due to a surplus in the whole system and ${of("line")} to a line or substation at its limit. The reason is the one the grid operator states in each dispatch order.`);
}
const monthly = (o: Overview) => mdTable([t("Mes", "Month"), t("Registro oficial, GWh", "Official registry, GWh"), t("Brecha estimada, GWh", "Estimated gap, GWh"), t("Banda, GWh", "Band, GWh")],
  Object.entries(o.same_hours.months).map(([m, x]) => [monthName(m), gwh(x.registry, 1), gwh(x.gap, 1), range(gwh(x.low, 1), gwh(x.high, 1))]));
const inSameHours = (o: Overview) => { const S = o.same_hours; return t(`En ${S.plants} centrales comparables, y solo en las horas que tienen registro, la diferencia entre la energía disponible estimada y la inyectada es de ${gwh(S.gap)} GWh (banda: ${range(gwh(S.low), gwh(S.high))}). El registro oficial anota ${gwh(S.registry)} GWh en esas mismas horas.`, `At ${S.plants} comparable plants, and only in hours with a registry entry, the difference between estimated available energy and injected energy is ${gwh(S.gap)} GWh (band: ${range(gwh(S.low), gwh(S.high))}). The official registry records ${gwh(S.registry)} GWh in those same hours.`); };
const unlisted = (o: Overview) => { const { curtailable: C, placebo: P } = o.zero_price; return t(`Además, en horas de precio cero sin reducción registrada, la diferencia es de ${gwh(C.gap)} GWh (banda: ${range(gwh(C.low), gwh(C.high))}) en ${C.plants} centrales. No demuestra por sí sola que haya habido un vertimiento. La misma cuenta en ${P.plants} centrales de control, donde debería dar cerca de cero, da ${gwh(P.gap)} GWh (banda: ${range(gwh(P.low), gwh(P.high))}).`, `In addition, in zero-price hours with no recorded reduction, the difference is ${gwh(C.gap)} GWh (band: ${range(gwh(C.low), gwh(C.high))}) at ${C.plants} plants. On its own it does not prove there was curtailment. The same calculation at ${P.plants} control plants, where it should be close to zero, gives ${gwh(P.gap)} GWh (band: ${range(gwh(P.low), gwh(P.high))}).`); };
async function officialTotal(o: Overview) {
  const listed = (await plants()).filter((p) => p.in_registry);
  return t(`El registro oficial del ${OPERATOR} anota ${gwh(o.registry)} GWh de energía solar reducida entre ${range(monthName(o.months[0]), monthName(o.months.at(-1)!)).replace(" a ", " y ")}, en ${listed.length} de las ${o.plants} centrales que cubre este sitio. En ese período las ${o.plants} centrales inyectaron ${gwh(o.injected)} GWh.`,
    `The official registry of the grid operator (${OPERATOR}) records ${gwh(o.registry)} GWh of reduced solar energy from ${period(o)}, at ${listed.length} of the ${o.plants} plants this site covers. In that period the ${o.plants} plants injected ${gwh(o.injected)} GWh.`);
}
const complete = async () => { const rows = await siting(), full = Math.max(...rows.map((b) => b.days)); return rows.filter((b) => b.days >= 0.98 * full); };

async function home(whole: boolean) {
  const o = await overview(), mw = sum(await plants(), (p) => p.mw), g = o.gates.gate1.fleet;
  return join(t("## Resumen de resultados", "## Summary of results"),
    list([await officialTotal(o), inSameHours(o), unlisted(o), reasons(o),
      t(`Cobertura: ${o.plants} centrales solares, ${num(mw / 1e3, 1)} GW de potencia neta según el catálogo, de Arica a Los Ríos, hora a hora, ${period(o)}.`, `Coverage: ${o.plants} solar plants, ${num(mw / 1e3, 1)} GW of net capacity in the catalogue, from Arica to Los Ríos, hour by hour, ${period(o)}.`),
      t(`Error del modelo para el conjunto de centrales en horas sin restricción: ${num(g.mae, 1)} % de la capacidad, con un sesgo de ${num(g.bias, 1)} %.`, `Model error for the whole fleet in unrestricted hours: ${num(g.mae, 1)} % of capacity, with a bias of ${num(g.bias, 1)} %.`),
      caveat(o)]),
    t(`Más respuestas en ${link("preguntas frecuentes", "preguntas")}. Para descargar o citar, vea ${link("datos abiertos", "datos")}.`, `More answers in ${link("frequently asked questions", "preguntas")}. To download or cite, see ${link("open data", "datos")}.`),
    t("## Centrales solares por región", "## Solar plants by region"), await regionTable(),
    whole && join(t("## Registro oficial y brecha estimada, por mes", "## Official registry and estimated gap, by month"),
      t(`En ${o.same_hours.plants} centrales comparables, solo horas con registro. La banda mensual suma los límites de cada hora y es más ancha que un intervalo de 90 %.`, `At ${o.same_hours.plants} comparable plants, only hours with a registry entry. The monthly band adds up hourly limits and is wider than a 90 % interval.`), monthly(o),
      t("## Las cuatro pruebas de validación", "## The four validation tests"), `${gatesIntro()} ${gatesChanged()}`, gateTable(o)));
}
const gateTable = (o: Overview) => mdTable([t("Prueba", "Test"), t("Resultado", "Result"), t("Detalle", "Detail")],
  gateAnswers(o).map((g, i) => [`${i + 1}. ${g.question}`, g.pass ? t("Pasa", "Pass") : t("No pasa", "Fail"), g.answer]));

async function plant(id: string) {
  const [all, o, zones] = await Promise.all([plants(), overview(), positions().catch(() => ({}))]), p = all.find((x) => x.id === +id)!;
  const months = await plantMonths(p.id), rows = Object.entries(months), n = name(p), total = (f: (x: (typeof rows)[0][1]) => number) => sum(rows, ([, x]) => f(x));
  const spot = Object.values(zones).find((z) => z.plants[p.id])?.plants[p.id], pending = Object.values(zones).some((z) => z.pending.includes(p.id));
  const bus = (await siting()).find((b) => b.id === p.busbar), k = (v: number) => num(v / 1e3, 1), hours = total((x) => x.registry_hours);
  const others = all.filter((x) => x.id !== p.id && x.region === p.region).sort((a, b) => +(b.commune === p.commune) - +(a.commune === p.commune) || b.mw - a.mw).slice(0, 8);
  const span = range(monthName(rows[0][0]), monthName(rows.at(-1)![0]));
  return join(t(`## ${n}: datos y respuestas`, `## ${n}: facts and answers`),
    t(`${n} es una central solar fotovoltaica de ${num(p.mw, 1)} MW netos en la comuna de ${p.commune}, ${regionName(p.region)}, Chile. Su propietario, según el catálogo del ${OPERATOR}, es ${p.owner.replace(/\.$/, "")}.`,
      `${n} is a photovoltaic solar plant of ${num(p.mw, 1)} MW net in the commune of ${p.commune}, ${regionName(p.region)}, Chile. Its owner, according to the catalogue of the grid operator (${OPERATOR}), is ${p.owner.replace(/\.$/, "")}.`),
    t(`### ¿Cuánta energía entrega ${n}?`, `### How much energy does ${n} deliver?`),
    t(`Entre ${span.replace(" a ", " y ")} inyectó ${k(total((x) => x.injected))} GWh a la red.`, `From ${span} it injected ${k(total((x) => x.injected))} GWh into the grid.`),
    t(`### ¿Cuánta energía de ${n} se redujo, según el registro oficial?`, `### How much of the energy of ${n} was reduced, according to the official registry?`),
    p.in_registry ? t(`El registro oficial anota ${k(p.registry)} GWh reducidos, en ${num(hours)} horas con registro. La energía disponible estimada menos la inyectada da ${k(total((x) => x.with.gap))} GWh en esas horas (banda: ${range(k(total((x) => x.with.low)), k(total((x) => x.with.high)))}).`,
      `The official registry records ${k(p.registry)} GWh reduced, in ${num(hours)} hours with an entry. Estimated available energy minus injected energy gives ${k(total((x) => x.with.gap))} GWh in those hours (band: ${range(k(total((x) => x.with.low)), k(total((x) => x.with.high)))}).`)
      : t("Esta central no figura en el registro oficial de reducciones.", "This plant does not appear in the official curtailment registry."),
    p.storage && t("Tiene baterías: parte de su energía se inyecta en otra hora, así que su brecha horaria no se puede leer directamente.", "It has storage: part of its energy is injected at another hour, so its hourly gap cannot be read directly."),
    p.understated && t("Estuvo limitada casi siempre, así que su energía disponible estimada es un mínimo.", "It was limited almost always, so its estimated available energy is a lower bound."),
    pending && t("Se corrigió su ubicación, pero la estimación aún usa la anterior.", "Its position was corrected, but the estimate still uses the earlier one."),
    t(`### ¿Qué tan exacta es la estimación en ${n}?`, `### How accurate is the estimate at ${n}?`),
    t(`En ${num(p.hours)} horas sin restricción, el error medio es de ${num(p.mae, 1)} % de la capacidad y el sesgo de ${num(p.bias, 1)} %. ${p.pass ? "Cumple" : "No cumple"} por sí sola los límites de error${p.pass ? "." : ", así que su brecha puede ser error del modelo."}`,
      `In ${num(p.hours)} unrestricted hours, the mean error is ${num(p.mae, 1)} % of capacity and the bias ${num(p.bias, 1)} %. On its own it ${p.pass ? "meets the error limits." : "does not meet the error limits, so its gap may be model error."}`),
    bus && join(t(`### ¿A qué precio se valoriza su energía?`, `### What is the price of its energy?`),
      t(`El costo marginal medio en su barra, ${link(busbar(bus.id), "emplazamiento", slug(bus.id))}, fue de ${num(bus.mean, 1)} USD/MWh, con ${num(bus.free)} horas al año a precio casi cero.`,
        `The mean marginal cost at its busbar, ${link(busbar(bus.id), "emplazamiento", slug(bus.id))}, was ${num(bus.mean, 1)} USD/MWh, with ${num(bus.free)} hours a year at almost zero price.`)),
    caveat(o),
    join(others.length > 0 && join(t("### Otras centrales solares de la región", "### Other solar plants in the region"), list(others.map((x) => `${link(name(x), "planta", x.id)}, ${x.commune}, ${num(x.mw, 1)} MW`))),
      t(`Vea todas las centrales de la ${link(regionName(p.region), "regiones", regionSlug(p.region))}.`, `See every plant in the ${link(regionName(p.region), "regiones", regionSlug(p.region))}.`)),
    WHOLE + join(t("## Mes a mes, en MWh", "## Month by month, in MWh"),
      mdTable([t("Mes", "Month"), t("Inyectado", "Injected"), t("Registro oficial", "Official registry"), t("Brecha en horas con registro", "Gap in hours with an entry"), t("Banda", "Band"), t("Brecha a precio cero sin registro", "Gap at zero price without entry")],
        rows.map(([m, x]) => [monthName(m), num(x.injected), num(x.registry), num(x.with.gap), range(num(x.with.low), num(x.with.high)), num(x.without.gap)])),
      t("## Datos para máquinas", "## Machine-readable data"),
      list([`JSON: ${"https://vertimiento.cl"}/data/p/${p.id}.json`, spot && t(`Ubicación: ${spot[0]}, ${spot[1]}`, `Position: ${spot[0]}, ${spot[1]}`), t(`Identificador del catálogo: ${p.id}`, `Catalogue identifier: ${p.id}`)])));
}
/** What follows is only for the Markdown version: on the page it is already in a table or a chart. */
const WHOLE = "<!--whole-->";

async function bus(id: string) {
  const b = (await siting()).find((x) => slug(x.id) === id)!, here = (await plants()).filter((p) => p.busbar === b.id).sort((a, c) => c.mw - a.mw), full = await complete(), n = busbar(b.id);
  const place = [...full].sort((a, c) => a.cost[8] - c.cost[8]).indexOf(b) + 1, months = Object.values(b.heat ?? {});
  const often = Array.from({ length: 24 }, (_, i) => { const v = months.map((m) => m[i]).filter((x): x is number => x != null); return v.length ? sum(v, (x) => x) / v.length : 0; });
  const free = often.flatMap((v, i) => (v >= 0.5 ? [i] : [])), run = free.length > 0 && free.at(-1)! - free[0] === free.length - 1;
  return join(t(`## Precio de la energía en ${n}: respuestas`, `## Energy price at ${n}: answers`),
    t(`### ¿Cuánto cuesta la energía en la barra ${n}?`, `### How much does energy cost at the ${n} busbar?`),
    t(`El costo marginal real promedió ${num(b.mean, 1)} USD/MWh entre ${monthName(b.from)} y ${monthName(b.to)}. Usando solo las 8 horas más baratas de cada día, el promedio baja a ${num(b.cost[8], 1)} USD/MWh.`,
      `The real marginal cost averaged ${num(b.mean, 1)} USD/MWh from ${monthName(b.from)} to ${monthName(b.to)}. Using only the 8 cheapest hours of each day, the average falls to ${num(b.cost[8], 1)} USD/MWh.`)
      + (place ? ` ${t(`Con ese uso, es la número ${place} de ${full.length} barras con datos completos, de menor a mayor costo.`, `For that use, it is number ${place} of ${full.length} busbars with complete data, from lowest to highest cost.`)}` : ""),
    t(`### ¿Cuántas horas al año la energía cuesta casi cero en ${n}?`, `### How many hours a year does energy cost almost nothing at ${n}?`),
    t(`Unas ${num(b.free)} horas al año tuvieron un precio de hasta 1 USD/MWh. ${pct(b.days4)} de los días tienen 4 o más horas seguidas así.`, `About ${num(b.free)} hours a year were priced at up to 1 USD/MWh. ${pct(b.days4)} of days have 4 or more such hours in a row.`)
      + (run ? ` ${t(`Entre las ${free[0]} y las ${free.at(-1)! + 1} h ocurre más de la mitad de los días.`, `Between ${free[0]}:00 and ${free.at(-1)! + 1}:00 it happens on more than half of the days.`)}` : ""),
    here.length > 0 && join(t(`### ¿Qué centrales solares están en ${n}?`, `### Which solar plants are at ${n}?`),
      list([...here.slice(0, 10).map((p) => `${link(name(p), "planta", p.id)}, ${p.commune}, ${num(p.mw, 1)} MW`), here.length > 10 && t(`y ${here.length - 10} más.`, `and ${here.length - 10} more.`)])),
    WHOLE + join(t("## Costo medio según las horas de uso al día", "## Mean cost by hours of use a day"),
      mdTable([t("Horas al día", "Hours a day"), "USD/MWh"], Object.entries(b.cost).map(([k, v]) => [k, num(v, 2)])),
      months.length > 0 && join(t("## Parte de los días con precio casi cero, por hora", "## Share of days at almost zero price, by hour"),
        mdTable([t("Hora", "Hour"), t("Días", "Days")], often.map((v, i) => [`${i}:00–${i + 1}:00`, pct(v)]))),
      t("Es solo energía a costo marginal: no incluye peajes, potencia, servicios complementarios ni impuestos. Supone que se conocen las horas más baratas de cada día. Es historia, no pronóstico.",
        "Energy at marginal cost only: no tolls, capacity, ancillary services or taxes. It assumes the cheapest hours of each day are known. This is history, not a forecast.")));
}
async function buses(whole: boolean) {
  const rows = [...await siting()].sort((a, b) => busbar(a.id).localeCompare(busbar(b.id))), full = await complete(), cheap = [...full].sort((a, b) => a.cost[8] - b.cost[8]), free = [...full].sort((a, b) => b.free - a.free);
  if (!cheap.length) return "";
  const one = (b: (typeof rows)[0]) => link(busbar(b.id), "emplazamiento", slug(b.id));
  return join(t("## Respuestas rápidas", "## Quick answers"),
    t("### ¿Dónde es más barata la energía eléctrica en Chile?", "### Where is electricity cheapest in Chile?"),
    t(`Para un consumo que usa las 8 horas más baratas de cada día, las barras de menor costo marginal fueron ${and(cheap.slice(0, 5).map((b) => `${one(b)} (${num(b.cost[8], 1)} USD/MWh)`))}. Se comparan ${full.length} barras con centrales solares y datos completos.`,
      `For a load that runs in the 8 cheapest hours of each day, the busbars with the lowest marginal cost were ${and(cheap.slice(0, 5).map((b) => `${one(b)} (${num(b.cost[8], 1)} USD/MWh)`))}. The comparison covers ${full.length} busbars with solar plants and complete data.`),
    t("### ¿Dónde hay más horas a precio casi cero?", "### Where are there most hours at almost zero price?"),
    t(`En ${and(free.slice(0, 3).map((b) => `${one(b)} (${num(b.free)} horas al año)`))}. Se cuenta como casi cero un precio de hasta 1 USD/MWh.`, `At ${and(free.slice(0, 3).map((b) => `${one(b)} (${num(b.free)} hours a year)`))}. Almost zero means a price of up to 1 USD/MWh.`),
    whole ? join(t("## Todas las barras", "## Every busbar"), mdTable([t("Barra", "Busbar"), t("Costo 8 h/día, USD/MWh", "Cost 8 h/day, USD/MWh"), t("Precio medio, USD/MWh", "Mean price, USD/MWh"), t("Horas al año casi a cero", "Hours a year near zero"), t("Días con datos", "Days with data")],
      rows.map((b) => [one(b), num(b.cost[8], 1), num(b.mean, 1), num(b.free), num(b.days)])))
      : join(t("### Todas las barras", "### Every busbar"), rows.map(one).join(" · ")));
}
async function region(id: string) {
  const r = (await regions()).find((x) => x.slug === id)!, all = await regions(), o = await overview(), n = regionName(r.name), top = r.rows[0], most = [...r.rows].sort((a, b) => b.registry - a.registry)[0];
  const months = await Promise.all(r.rows.map((p) => plantMonths(p.id))), injected = sum(months, (m) => sum(Object.values(m), (x) => x.injected));
  const towns = [...new Set(r.rows.map((p) => p.commune))].map((c) => ({ c, mw: sum(r.rows.filter((p) => p.commune === c), (p) => p.mw) })).sort((a, b) => b.mw - a.mw);
  const byMw = [...all].sort((a, b) => b.mw - a.mw).indexOf(all.find((x) => x.slug === id)!) + 1;
  return join(t("## En breve", "## In short"),
    t(`Este sitio cubre ${num(r.rows.length)} ${r.rows.length === 1 ? "central solar" : "centrales solares"} en la ${n}, con ${num(r.mw)} MW en total. Es la número ${byMw} de ${all.length} regiones por potencia solar. Entre ${period(o).replace(" a ", " y ")} inyectaron ${num(injected / 1e3)} GWh.`,
      `This site covers ${num(r.rows.length)} solar ${r.rows.length === 1 ? "plant" : "plants"} in the ${n}, with ${num(r.mw)} MW in total. It is number ${byMw} of ${all.length} regions by solar capacity. From ${period(o)} they injected ${num(injected / 1e3)} GWh.`),
    t(`### ¿Cuál es la central solar más grande de la ${n}?`, `### Which is the largest solar plant in the ${n}?`),
    t(`${link(name(top), "planta", top.id)}, en ${top.commune}, con ${num(top.mw, 1)} MW.`, `${link(name(top), "planta", top.id)}, in ${top.commune}, with ${num(top.mw, 1)} MW.`)
      + (towns.length > 1 ? t(` Las comunas con más potencia son ${and(towns.slice(0, 3).map((x) => `${x.c} (${num(x.mw)} MW)`))}.`, ` The communes with most capacity are ${and(towns.slice(0, 3).map((x) => `${x.c} (${num(x.mw)} MW)`))}.`) : ""),
    t(`### ¿Cuánta energía solar se redujo en la ${n}?`, `### How much solar energy was reduced in the ${n}?`),
    r.listed ? t(`El registro oficial anota ${num(r.registry / 1e3, 1)} GWh en ${r.listed} ${r.listed === 1 ? "central" : "centrales"}. La que más tiene es ${link(name(most), "planta", most.id)}, con ${num(most.registry / 1e3, 1)} GWh.`,
      `The official registry records ${num(r.registry / 1e3, 1)} GWh at ${r.listed} ${r.listed === 1 ? "plant" : "plants"}. The one with most is ${link(name(most), "planta", most.id)}, with ${num(most.registry / 1e3, 1)} GWh.`)
      : t("Ninguna de sus centrales figura en el registro oficial de reducciones.", "None of its plants appears in the official curtailment registry."),
    t("## Centrales, de mayor a menor potencia", "## Plants, from largest to smallest"), plantRows(r.rows),
    t("## Otras regiones", "## Other regions"), all.filter((x) => x.slug !== id).map((x) => link(x.name, "regiones", x.slug)).join(" · "));
}
async function regionIndex() {
  const all = await regions(), big = [...all].sort((a, b) => b.mw - a.mw), most = [...all].sort((a, b) => b.registry - a.registry), total = sum(all, (r) => r.registry);
  return join(t("## Comparación", "## Comparison"),
    t(`Las regiones con más potencia solar en este sitio son ${and(big.slice(0, 3).map((r) => `${r.name} (${num(r.mw)} MW)`))}.`, `The regions with most solar capacity on this site are ${and(big.slice(0, 3).map((r) => `${r.name} (${num(r.mw)} MW)`))}.`)
      + (total > 0 ? t(` El ${pct((most[0].registry + (most[1]?.registry ?? 0)) / total)} de la energía solar que el registro oficial anota como reducida está en ${and(most.slice(0, 2).map((r) => r.name))}.`, ` ${pct((most[0].registry + (most[1]?.registry ?? 0)) / total)} of the solar energy that the official registry records as reduced is in ${and(most.slice(0, 2).map((r) => r.name))}.`) : ""), await regionTable());
}
async function faq() {
  const [o, all, past, full] = await Promise.all([overview(), plants(), historyData(), complete()]), g = o.gates, months = Object.entries(o.same_hours.months).sort((a, b) => b[1].registry - a[1].registry);
  const top = [...all].sort((a, b) => b.registry - a.registry).filter((p) => p.registry > 0).slice(0, 5), reg = (await regions()).sort((a, b) => b.registry - a.registry).filter((r) => r.registry > 0).slice(0, 3), cheap = [...full].sort((a, b) => a.cost[8] - b.cost[8]).slice(0, 3);
  const old = past?.years.filter((y) => y.joined) ?? [];
  return join(t("## Energía solar disponible e inyectada", "## Available and injected solar energy"),
    t("### ¿Qué es el vertimiento de energía solar?", "### What is solar curtailment?"),
    t("Es la energía que una central pudo generar con el sol que tuvo y que no se inyectó a la red porque se le limitó la potencia. También se le llama recorte, reducción o, en inglés, curtailment. No toda la energía disponible que no se inyecta es vertimiento: también hay fallas, decisiones de la central y errores de estimación.", "It is the energy that a plant could have generated with the sun it had, and that was not injected into the grid because its output was limited. In Chile it is called vertimiento, recorte or reducción. Not all available energy that is not injected is curtailment: there are also faults, decisions of the plant and estimation errors."),
    t("### ¿Cuánta energía solar se ha reducido en Chile?", "### How much solar energy has been curtailed in Chile?"), await officialTotal(o),
    t("### ¿Qué muestra la estimación de este sitio?", "### What does the estimate on this site show?"), `${inSameHours(o)} ${unlisted(o)} ${caveat(o)}`,
    reasons(o) && join(t("### ¿Por qué se limita a las centrales solares en Chile?", "### Why are solar plants limited in Chile?"), reasons(o)),
    months.length > 2 && join(t("### ¿En qué meses se reduce más energía solar?", "### In which months is most solar energy reduced?"),
      t(`En las centrales comparables, los meses con más energía anotada fueron ${and(months.slice(0, 3).map(([m, x]) => `${monthName(m)} (${gwh(x.registry)} GWh)`))}. El menor fue ${monthName(months.at(-1)![0])} (${gwh(months.at(-1)![1].registry)} GWh).`,
        `At comparable plants, the months with most energy recorded were ${and(months.slice(0, 3).map(([m, x]) => `${monthName(m)} (${gwh(x.registry)} GWh)`))}. The lowest was ${monthName(months.at(-1)![0])} (${gwh(months.at(-1)![1].registry)} GWh).`)),
    reg.length > 0 && join(t("### ¿En qué regiones se concentra?", "### Which regions account for most of it?"),
      t(`Según el registro oficial, en ${and(reg.map((r) => `${link(r.name, "regiones", r.slug)} (${num(r.registry / 1e3)} GWh)`))}.`, `According to the official registry, ${and(reg.map((r) => `${link(r.name, "regiones", r.slug)} (${num(r.registry / 1e3)} GWh)`))}.`)),
    top.length > 0 && join(t("### ¿Qué centrales solares tienen más reducciones anotadas?", "### Which solar plants have most reductions recorded?"),
      t(`En el registro oficial, ${and(top.map((p) => `${link(name(p), "planta", p.id)} (${num(p.registry / 1e3)} GWh)`))}. No están ajustadas por tamaño: una central grande suele sumar más.`, `In the official registry, ${and(top.map((p) => `${link(name(p), "planta", p.id)} (${num(p.registry / 1e3)} GWh)`))}. These are not adjusted for size: a large plant usually adds up to more.`)),
    old.length > 0 && join(t("### ¿Hay datos de años anteriores?", "### Is there data for earlier years?"),
      t(`Sí, en una serie aparte con otro satélite: ${old.map((y) => `${range(monthName(y.from), monthName(y.to))}, ${num(y.registry_gwh)} GWh en el registro y ${num(y.physical_gwh)} GWh de brecha estimada en esas horas`).join("; ")}. No se deben unir las dos series para medir un cambio en el tiempo.`,
        `Yes, in a separate series from another satellite: ${old.map((y) => `${range(monthName(y.from), monthName(y.to))}, ${num(y.registry_gwh)} GWh in the registry and ${num(y.physical_gwh)} GWh of estimated gap in those hours`).join("; ")}. The two series must not be joined to measure a change over time.`)),
    t("## Precio de la energía", "## Energy price"),
    t("### ¿Qué es el costo marginal y por qué llega a cero?", "### What is the marginal cost and why does it reach zero?"),
    t("Es el costo de producir una unidad más de energía en un punto de la red y una hora dada. Cuando hay más sol y viento de lo que se puede consumir o transportar, la unidad siguiente no cuesta combustible y el precio cae a cero.", "It is the cost of producing one more unit of energy at a point of the grid in a given hour. When there is more sun and wind than can be used or carried, the next unit needs no fuel and the price falls to zero."),
    cheap.length > 0 && join(t("### ¿Dónde y cuándo la energía cuesta casi cero en Chile?", "### Where and when does energy cost almost nothing in Chile?"),
      t(`Sobre todo de día. Para un consumo de 8 horas diarias, las barras más baratas fueron ${and(cheap.map((b) => `${link(busbar(b.id), "emplazamiento", slug(b.id))} (${num(b.cost[8], 1)} USD/MWh)`))}. El ranking completo está en ${link("dónde y cuándo", "emplazamiento")}.`,
        `Mostly by day. For a load of 8 hours a day, the cheapest busbars were ${and(cheap.map((b) => `${link(busbar(b.id), "emplazamiento", slug(b.id))} (${num(b.cost[8], 1)} USD/MWh)`))}. The full ranking is in ${link("where and when", "emplazamiento")}.`)),
    t("## Sobre este sitio", "## About this site"),
    t("### ¿Cómo se calcula la energía solar disponible?", "### How is available solar energy calculated?"),
    t(`Un modelo físico calcula cuánta energía pudo inyectar cada central en cada hora. Usa la radiación solar estimada con información satelital, la temperatura, el viento y el diseño de la central, que se ajusta con horas sin restricción. Después se compara con la generación real y con el registro oficial, cuyos valores nunca entran en la estimación. El detalle está en ${link("metodología y límites", "metodo")}.`, `A physical model works out how much energy each plant could have injected in each hour. It uses solar irradiance estimated from satellite information, temperature, wind and the plant's design, which is fitted on unrestricted hours. The result is then compared with real generation and with the official registry, whose values never enter the estimate. Details in ${link("method and limits", "metodo")}.`),
    t("### ¿Qué tan confiable es?", "### How reliable is it?"),
    t(`Para el conjunto de centrales, el error medio en horas sin restricción es de ${num(g.gate1.fleet.mae, 1)} % de la capacidad. Para una sola central el error mediano es de ${num(g.gate1.median_plant_mae, 1)} %, y ${g.gate1.plants_passed} de ${g.gate1.plants_tested} cumplen los límites por sí solas. ${caveat(o)}`,
      `For the whole fleet, the mean error in unrestricted hours is ${num(g.gate1.fleet.mae, 1)} % of capacity. For a single plant the median error is ${num(g.gate1.median_plant_mae, 1)} %, and ${g.gate1.plants_passed} of ${g.gate1.plants_tested} meet the limits on their own. ${caveat(o)}`),
    t("### ¿Es una fuente oficial?", "### Is this an official source?"),
    t(`No. Es un proyecto independiente y de código abierto, sin relación con el ${OPERATOR}. Usa sus datos públicos de generación, precios y reducciones.`, `No. It is an independent, open-source project, not affiliated with the grid operator (${OPERATOR}). It uses the operator's public data on generation, prices and reductions.`),
    t("### ¿Por qué la cifra oficial y la calculada pueden diferir?", "### Why can the official and the calculated figures differ?"),
    t("El registro oficial es el pronóstico del día anterior menos lo generado, así que hereda el error de ese pronóstico. La estimación de este sitio usa la radiación observada por satélite en esa misma hora y tiene su propio error, que se muestra como una banda.", "The official registry is the day-ahead forecast minus generation, so it inherits the error of that forecast. The estimate on this site uses the irradiance observed by satellite in that same hour and has its own error, shown as a band."),
    t("### ¿Puedo descargar, usar y citar los datos?", "### Can I download, use and cite the data?"),
    t(`Sí. Los datos tienen licencia CC BY 4.0, que pide citar la fuente, y el código, licencia MIT. Los archivos y la forma de citar están en ${link("datos abiertos", "datos")}.`, `Yes. The data are under the CC BY 4.0 licence, which asks you to cite the source, and the code under the MIT licence. The files and how to cite them are in ${link("open data", "datos")}.`),
    t("## Glosario", "## Glossary"),
    list(([["Energía disponible", "Available energy", "lo que la central pudo inyectar con el sol que tuvo. Es una estimación, con su banda.", "what the plant could have injected with the sun it had. An estimate, with its band."],
      ["Energía inyectada", "Injected energy", "lo que la central entregó a la red. Es un dato publicado.", "what the plant delivered to the grid. Published data."],
      ["Brecha estimada", "Estimated gap", "energía disponible estimada menos energía inyectada; en los archivos y en el servidor MCP aparece como physical gap. Puede deberse a reducciones, fallas, suciedad, decisiones de la central o error del modelo.", "estimated available energy minus injected energy; the files and the MCP server call it physical gap. It may come from reductions, faults, soiling, decisions of the plant or model error."],
      ["Vertimiento", "Curtailment", "energía disponible que no se inyecta porque se limitó la potencia de la central. Este sitio no usa la palabra para sus propias cifras mientras no pasen las cuatro pruebas.", "available energy that is not injected because the plant's output was limited. This site does not use the word for its own figures until all four tests pass."],
      ["Centrales de control", "Control plants", "centrales pequeñas que no figuran en el registro de reducciones. Con ellas se comprueba si el modelo muestra una brecha donde no debería.", "small plants that do not appear in the curtailment registry. They show whether the model finds a gap where it should not."],
      ["Registro de reducciones", "Curtailment registry", `la cifra oficial de energía reducida que publica el ${OPERATOR}: el pronóstico del día anterior menos la generación.`, `the official figure of reduced energy published by the ${OPERATOR}: the day-ahead forecast minus generation.`],
      ["Barra", "Busbar", "punto de conexión a la red, donde se calcula el precio.", "connection point of the grid, where the price is worked out."],
      ["Costo marginal (CMg)", "Marginal cost (CMg)", "precio horario de la energía en una barra, en USD/MWh.", "hourly price of energy at a busbar, in USD/MWh."],
      ["Horas sin restricción", "Unrestricted hours", `horas sin registro y con precio sobre ${num(o.limits.price_free)} USD/MWh. Con ellas se mide el error del modelo.`, `hours without a registry entry and priced above ${num(o.limits.price_free)} USD/MWh. The model error is measured on them.`],
      ["SEN", "SEN", "Sistema Eléctrico Nacional, la red eléctrica de Chile.", "Sistema Eléctrico Nacional, the national grid of Chile."],
      ["PMGD", "PMGD", "pequeño medio de generación distribuida, una central pequeña conectada a la red de distribución.", "small distributed generation plant, connected to the distribution network."]] as const).map(([a, b, c, d]) => `**${t(a, b)}:** ${t(c, d)}`)));
}
async function dataPage() {
  const o = await overview(), site = "https://vertimiento.cl", example = [...await plants()].sort((a, b) => b.registry - a.registry)[0], someBus = example.busbar ?? "";
  return join(t("## Qué es original y qué es cálculo propio", "## What is original and what is calculated here"),
    t(`La energía inyectada, el registro de reducciones y los precios son datos del ${OPERATOR}. La radiación y el clima vienen de Open-Meteo, NSRDB (NREL) y NASA POWER. La energía disponible, sus límites y la clase de cada hora son cálculos de este proyecto, que es independiente y no está afiliado al Coordinador.`,
      `Injected energy, the curtailment registry and prices are data of the grid operator (${OPERATOR}). Irradiance and weather come from Open-Meteo, NSRDB (NREL) and NASA POWER. Available energy, its limits and the class of each hour are calculations of this project, which is independent and not affiliated with the grid operator.`),
    t("## Descargar la serie horaria", "## Download the hourly series"),
    t(`Los datos hora a hora de las ${o.plants} centrales se publican en [GitHub Releases](${RELEASES}), en Parquet y CSV, con sumas de verificación. Cada fila es una central y una hora.`, `The hour-by-hour data of the ${o.plants} plants is published in [GitHub Releases](${RELEASES}), as Parquet and CSV, with checksums. Each row is one plant and one hour.`),
    mdTable([t("Columna", "Column"), t("Qué es", "What it is")], ([["plant_id", "identificador de la central en el catálogo", "identifier of the plant in the catalogue"], ["time_utc", "fin de la hora, en UTC", "end of the hour, in UTC"], ["injected_mwh", "energía inyectada", "energy injected"], ["available_mwh", "energía disponible estimada", "estimated available energy"],
      ["available_low_mwh, available_high_mwh", "límites 5 y 95 % de la estimación", "5 and 95 % limits of the estimate"], ["registry_mwh", "reducción anotada en el registro oficial", "reduction recorded in the official registry"], ["price_usd_mwh", "costo marginal en la barra de la central", "marginal cost at the busbar of the plant"], ["status", "clase de la hora: con registro, sin restricción, precio cero y otras", "class of the hour: registry entry, unrestricted, zero price and others"]]).map(([a, b, c]) => [`\`${a}\``, t(b, c)])),
    t(`La serie de enero de 2024 a marzo de 2025 va aparte, en el [release histórico](${RELEASES}/tag/history-v1.0): viene de otro satélite y no se debe unir a la principal.`, `The series from January 2024 to March 2025 is separate, in the [history release](${RELEASES}/tag/history-v1.0): it comes from another satellite and must not be joined to the main one.`),
    t("## Archivos JSON de este sitio", "## JSON files of this site"),
    list([t(`[Resumen](${site}/data/overview.json): totales, meses, zonas y las cuatro pruebas de validación.`, `[Overview](${site}/data/overview.json): totals, months, zones and the four validation tests.`),
      t(`[Centrales](${site}/data/plants.json): catálogo con región, comuna, dueño, MW, error y registro en MWh.`, `[Plants](${site}/data/plants.json): catalogue with region, commune, owner, MW, error and registry in MWh.`),
      t(`[Barras](${site}/data/siting.json): costo marginal por barra, en USD/MWh, según las horas de uso.`, `[Busbars](${site}/data/siting.json): marginal cost by busbar, in USD/MWh, by hours of use.`),
      t(`Una central: \`${site}/data/p/<id>.json\`, por ejemplo [${name(example)}](${site}/data/p/${example.id}.json). Trae los totales de cada mes y las columnas horarias.`, `One plant: \`${site}/data/p/<id>.json\`, for example [${name(example)}](${site}/data/p/${example.id}.json). It holds the totals of each month and the hourly columns.`),
      someBus && t(`Precio horario de una barra: \`${site}/data/b/<barra>.json\`, por ejemplo [${busbar(someBus)}](${site}/data/b/${someBus}.json).`, `Hourly price of a busbar: \`${site}/data/b/<busbar>.json\`, for example [${busbar(someBus)}](${site}/data/b/${someBus}.json).`)]),
    t("En los archivos por central las horas van en hora de Chile, desde la primera del mes. Columnas: `inj` inyectada, `av` disponible, `reg` registro, `ord` orden de despacho, `say` potencia disponible según la orden, `why` motivo y `status` clase de la hora.",
      "In the files by plant the hours are in Chilean time, from the first of the month. Columns: `inj` injected, `av` available, `reg` registry, `ord` dispatch order, `say` available power as stated in the order, `why` reason and `status` class of the hour."),
    mdTable(["status", t("Clase de la hora", "Class of the hour")], STATUS.map((x, i) => [i, t(...x)])), mdTable(["why", t("Motivo de la orden", "Reason of the order")], WHY.map((x, i) => [i, t(...x)])),
    t("## Código y documentación", "## Code and documentation"),
    list([t(`[Código fuente](${REPO}), con licencia MIT y los pasos para reconstruir los datos.`, `[Source code](${REPO}), under the MIT licence, with the steps to rebuild the data.`),
      t(`[Metodología de cálculo](${REPO}/blob/main/METHOD.md), en inglés. En este sitio, ${link("metodología, validación y límites", "metodo")}.`, `[Calculation method](${REPO}/blob/main/METHOD.md). On this site, ${link("method, validation and limits", "metodo")}.`),
      t(`[Investigación sobre viento y entorno](${REPO}/blob/main/docs/INVESTIGACION.md).`, `[Research on wind and surroundings](${REPO}/blob/main/docs/INVESTIGACION.md), in Spanish.`),
      t(`[Protocolo de la reconstrucción histórica](${REPO}/blob/main/docs/HISTORY_PROTOCOL.md), en inglés.`, `[Protocol of the historical reconstruction](${REPO}/blob/main/docs/HISTORY_PROTOCOL.md).`),
      t(`[Catálogo de las API del Coordinador](${REPO}/blob/main/docs/API_CATALOGUE.md), de donde salen los datos originales.`, `[Catalogue of the grid operator's APIs](${REPO}/blob/main/docs/API_CATALOGUE.md), where the original data come from.`)]),
    t("## Para asistentes de IA y buscadores", "## For AI assistants and search engines"),
    list([t("Cada página tiene una versión en Markdown: agregue `.md` a su dirección, por ejemplo `/planta/1900.md`. La portada está en `/index.md`.", "Every page has a Markdown version: add `.md` to its address, for example `/en/plants/1900.md`. The home page is at `/en.md`."),
      t(`[llms.txt](${site}/llms.txt) es el índice y [llms-full.txt](${site}/llms-full.txt) reúne el contenido principal en un solo archivo.`, `[llms.txt](${site}/en/llms.txt) is the index and [llms-full.txt](${site}/en/llms-full.txt) gathers the main content in one file.`),
      t(`Un [servidor MCP](${REPO}/tree/main/mcp) permite consultar los datos desde Claude y otros asistentes. Se instala en su equipo.`, `An [MCP server](${REPO}/tree/main/mcp) lets Claude and other assistants query the data. It is installed on your computer.`)]),
    t("## Cómo citar", "## How to cite"),
    t(`curtailment-cl, estimación horaria independiente de la energía solar disponible en Chile, ${site}, licencia CC BY 4.0. Cite también las fuentes originales: ${OPERATOR}, Open-Meteo, NSRDB (NREL) y NASA POWER.`, `curtailment-cl, independent hourly estimate of available solar energy in Chile, ${site}, CC BY 4.0 licence. Cite the original sources too: ${OPERATOR}, Open-Meteo, NSRDB (NREL) and NASA POWER.`),
    caveat(o));
}
/** The study of docs/INVESTIGACION.md, with the figures of research.json. */
async function study() {
  const x = await research(), G = x.wind.gap, S = x.surroundings, base = x.candidates.base.plant.mae, best = x.candidates.L.plant.mae, g = x.wind.confirmation.norte_grande.tracker.at(-1)!;
  return join(t("## Respuestas rápidas", "## Quick answers"),
    t("### ¿El viento, los cerros o los árboles explican la brecha?", "### Do wind, hills or trees explain the gap?"),
    t(`Muy poco, según este estudio. De los ${num(x.gap.gwh)} GWh de brecha a precio cero sin reducción registrada, entre abril de 2025 y noviembre de 2026, el viento explicaría unos ${num(G.explained_gwh)} GWh (${range(num(G.band_gwh[0]), num(G.band_gwh[1]))}) y los cerros ${num(x.hills.gap.explained_gwh, 1)} GWh. Son estimaciones, no causas demostradas.`, `Very little, according to this study. Of the ${num(x.gap.gwh)} GWh gap at zero price with no recorded reduction, from April 2025 to November 2026, wind would explain about ${num(G.explained_gwh)} GWh (${range(num(G.band_gwh[0]), num(G.band_gwh[1]))}) and hills ${num(x.hills.gap.explained_gwh, 1)} GWh. These are estimates, not proven causes.`),
    await studyNote(x),
    g.loss != null && g.band && join(t("### ¿Cuánto pierde una central solar con viento fuerte?", "### How much does a solar plant lose in strong wind?"),
      t(`En el Norte Grande, las centrales con seguidor pierden ${num(g.loss, 1)} % de su capacidad (${range(num(g.band[0], 1), num(g.band[1], 1))}) con ráfagas sobre ${g.from_kmh} km/h. No es seguro que la causa sea el seguidor. En el Centro y el Sur no se ve pérdida.`,
        `In the far north, plants with trackers lose ${num(g.loss, 1)} % of capacity (${range(num(g.band[0], 1), num(g.band[1], 1))}) at gusts above ${g.from_kmh} km/h. It is not certain that the tracker is the cause. In the centre and the south no loss is seen.`)),
    t("### ¿Cuánta sombra dan los árboles y las construcciones?", "### How much shade do trees and buildings cast?"),
    t(`Poca: a ${S.near_over_1pct} de ${S.plants} centrales les quitan más de 1 % de la energía del año, con un máximo de ${num(S.max_near, 1)} %.`, `Little: at ${S.near_over_1pct} of ${S.plants} plants they take more than 1 % of the year's energy, at most ${num(S.max_near, 1)} %.`),
    t("### ¿Los aerosoles y la humedad explican la brecha?", "### Do aerosols and water vapour explain the gap?"),
    t("Poco. Con cielo despejado, un día cargado de cualquiera de los dos deja la estimación entre 0,6 y 0,8 puntos de capacidad más alta. Juntos explicarían unos 8 de los 361 GWh de brecha de la versión 1.2 de los datos (entre 5,9 y 9,8). El resto sigue siendo una brecha no explicada.", "Little. Under a clear sky, a day heavy in either leaves the estimate 0.6 to 0.8 points of capacity higher. Together they would explain about 8 of the 361 GWh gap in version 1.2 of the data (between 5.9 and 9.8). The rest is still an unexplained gap."),
    t("### ¿Cambió la estimación publicada?", "### Did the published estimate change?"),
    t(`No. Para el viento y el entorno se probaron cuatro correcciones con reglas escritas de antemano y ninguna las cumplió. La mejor baja el error de una central promedio de ${num(base, 2)} a ${num(best, 2)} % de la capacidad.`, `No. For wind and surroundings, four corrections were tried under rules written in advance, and none met them. The best lowers the error of an average plant from ${num(base, 2)} to ${num(best, 2)} % of capacity.`),
    t("La corrección por aerosoles y humedad tampoco cumplió la suya: baja ese error de 7,09 a 7,06 puntos, en otro grupo de centrales, y empeora el sesgo a mediodía.", "The correction for aerosols and water vapour did not meet its own rule either: it lowers that error from 7.09 to 7.06 points, in another group of plants, and makes the midday bias worse."),
    t(`Los informes completos están en GitHub: [viento y entorno](${REPO}/blob/main/docs/INVESTIGACION.md) y [aerosoles y humedad](${REPO}/blob/main/docs/INVESTIGACION_AEROSOLES.md).`, `The full reports, in Spanish, are on GitHub: [wind and surroundings](${REPO}/blob/main/docs/INVESTIGACION.md) and [aerosols and water vapour](${REPO}/blob/main/docs/INVESTIGACION_AEROSOLES.md).`));
}
async function method() {
  const prose = (await methodView()).find((e) => (e as Element).classList?.contains("prose")) as Element;
  return join(t("## Las cuatro pruebas de validación", "## The four validation tests"), `${gatesIntro()} ${gatesChanged()}`, gateTable(await overview()), fromNode(prose));
}
async function plantIndex(whole: boolean) {
  const all = await plants(), big = [...all].sort((a, b) => b.mw - a.mw), n = await regions();
  return join(t("## Centrales solares de Chile: respuestas rápidas", "## Solar plants of Chile: quick answers"),
    t("### ¿Cuál es la central solar más grande de Chile?", "### Which is the largest solar plant in Chile?"),
    t(`De las ${all.length} que cubre este sitio, ${and(big.slice(0, 3).map((p) => `${link(name(p), "planta", p.id)} (${num(p.mw, 1)} MW, ${p.commune})`))} son las de mayor potencia neta.`, `Of the ${all.length} covered by this site, ${and(big.slice(0, 3).map((p) => `${link(name(p), "planta", p.id)} (${num(p.mw, 1)} MW, ${p.commune})`))} have the highest net capacity.`),
    t("### ¿Cuántas centrales solares hay en cada región?", "### How many solar plants are there in each region?"), list(n.map((r) => `${link(r.name, "regiones", r.slug)}: ${num(r.rows.length)}, ${num(r.mw)} MW`)),
    whole && join(t("## Todas las centrales", "## Every plant"), plantRows(big)));
}

async function raw(key: Key, arg: string | undefined, whole: boolean): Promise<string> {
  if (key === "") return home(whole);
  if (key === "planta") return arg ? plant(arg) : plantIndex(whole);
  if (key === "emplazamiento") return arg ? bus(arg) : buses(whole);
  if (key === "regiones") return arg ? region(arg) : regionIndex();
  if (key === "preguntas") return faq();
  if (key === "datos") return dataPage();
  if (key === "investigacion") return study();
  return whole ? method() : "";
}
/** `whole`: for the Markdown version, with what the page shows as charts and tables. */
export async function text(key: Key, arg: string | undefined, whole: boolean) {
  const x = await raw(key, arg, whole);
  return whole ? x.replace(WHOLE, "") : x.split(WHOLE)[0];
}
