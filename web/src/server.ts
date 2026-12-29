/** Server side: every page of the site, its title, description and structured data, and its content as HTML and as Markdown. */
import { parseHTML } from "linkedom";
import { overview, plants, positions, siting, type Busbar, type Overview, type Plant } from "./data";
import { busbar, h, num, setLang, t, type Lang } from "./dom";
import { KEYS, LIVE, markdown, slug, url, type Key } from "./links";
import { questions, tidy, toSections } from "./markdown";
import { caveat, period, regionName, regions, RELEASES, REPO, text } from "./text";
import { content } from "./views";

export const SITE = "https://vertimiento.cl";
export interface Page { key: Key; arg?: string; lang: Lang }
export interface Meta { title: string; description: string; data: object[] }

export async function pages(): Promise<Page[]> {
  const args: Record<Key, string[]> = { "": [], metodo: [], investigacion: [], planta: (await plants()).map((p) => String(p.id)), emplazamiento: (await siting()).map((b) => slug(b.id)),
    regiones: (await regions()).map((r) => r.slug), preguntas: [], datos: [] };
  return KEYS.flatMap((key) => (["es", "en"] as const).flatMap((lang) => [{ key, lang }, ...args[key].map((arg) => ({ key, lang, arg }))]));
}

const LABEL: Record<Key, () => string> = {
  "": () => t("Resumen", "Overview"), planta: () => t("Plantas", "Plants"), emplazamiento: () => t("Dónde y cuándo", "Where and when"), metodo: () => t("Método", "Method"),
  investigacion: () => t("Investigación", "Research"),
  regiones: () => t("Regiones", "Regions"), preguntas: () => t("Preguntas frecuentes", "Frequently asked questions"), datos: () => t("Datos abiertos", "Open data"),
};
export const label = (key: Key, lang: Lang) => { setLang(lang); return LABEL[key](); };

const crumbs = (key: Key, name: string, here: string) => ({ "@type": "BreadcrumbList", itemListElement: [
  { "@type": "ListItem", position: 1, name: LABEL[""](), item: SITE + url("") }, { "@type": "ListItem", position: 2, name: LABEL[key](), item: SITE + url(key) },
  { "@type": "ListItem", position: 3, name, item: SITE + here }] });
const OWNER = { "@type": "Organization", "@id": `${SITE}/#org`, name: "curtailment-cl", url: SITE, logo: `${SITE}/icon.svg`, sameAs: [REPO] };
const LICENCE = "https://creativecommons.org/licenses/by/4.0/", CHILE = { "@type": "Country", name: "Chile" };
const file = (path: string, encodingFormat: string) => ({ "@type": "DataDownload", encodingFormat, contentUrl: path.startsWith("/") ? SITE + path : path });
const dataset = (o: Overview, name: string, description: string, at: string, more: object) => ({ "@type": "Dataset", name, description, url: SITE + at, license: LICENCE, isAccessibleForFree: true,
  creator: { "@id": OWNER["@id"] }, temporalCoverage: o.period.join("/"), spatialCoverage: CHILE, inLanguage: ["es", "en"], ...more });
const wholeSet = (o: Overview) => dataset(o, t("Energía solar disponible en Chile, hora a hora", "Solar energy available in Chile, hour by hour"),
  t(`Estimación horaria independiente de la energía que ${o.plants} plantas solares de Chile pudieron inyectar, con su banda, junto a la energía inyectada, el registro oficial de reducciones y el costo marginal. ${caveat(o)}`,
    `Independent hourly estimate of the energy that ${o.plants} solar plants in Chile could have injected, with its band, next to injected energy, the official curtailment registry and the marginal cost. ${caveat(o)}`), url("datos"),
  { "@id": `${SITE}/#dataset`, keywords: ["curtailment", "vertimiento", "solar", "Chile", "costo marginal", "marginal cost"], measurementTechnique: t("Modelo físico con irradiancia satelital", "Physical model with satellite irradiance"),
    variableMeasured: ["injected_mwh", "available_mwh", "available_low_mwh", "available_high_mwh", "registry_mwh", "price_usd_mwh"], isBasedOn: ["https://www.coordinador.cl/", "https://open-meteo.com/", "https://power.larc.nasa.gov/"],
    distribution: [file(RELEASES, "application/vnd.apache.parquet"), file(RELEASES, "text/csv"), file("/data/overview.json", "application/json"), file("/data/plants.json", "application/json"), file("/data/siting.json", "application/json")] });

function plantMeta(p: Plant, o: Overview, spot?: [number, number]): Meta {
  const about = period(o);
  const where = `${p.commune}, ${p.region}`;
  return {
    title: t(`${p.name}, planta solar en ${p.commune}`, `${p.name}, solar plant in ${p.commune}`),
    description: t(`Planta solar de ${num(p.mw, 1)} MW en ${where}. Energía inyectada y energía que el sol permitía, hora a hora, ${about}. `, `Solar plant of ${num(p.mw, 1)} MW in ${where}. Energy injected and energy the sun allowed, hour by hour, ${about}. `)
      + (p.in_registry ? t(`El registro oficial anota ${num(p.registry / 1e3, 1)} GWh reducidos.`, `The official registry records ${num(p.registry / 1e3, 1)} GWh curtailed.`) : t("No figura en el registro oficial de reducciones.", "Not in the official curtailment registry.")),
    data: [crumbs("planta", p.name, url("planta", p.id)),
      { "@type": "Place", "@id": `${SITE}/planta/${p.id}#place`, name: p.name, description: t(`Planta solar fotovoltaica de ${num(p.mw, 1)} MW`, `Photovoltaic solar plant of ${num(p.mw, 1)} MW`), url: SITE + url("planta", p.id),
        address: { "@type": "PostalAddress", addressLocality: p.commune, addressRegion: p.region, addressCountry: "CL" }, ...(spot && { geo: { "@type": "GeoCoordinates", latitude: spot[0], longitude: spot[1] } }),
        additionalProperty: [{ "@type": "PropertyValue", name: t("Potencia neta", "Net capacity"), value: p.mw, unitText: "MW" }, { "@type": "PropertyValue", name: t("Propietario", "Owner"), value: p.owner }] },
      dataset(o, t(`Energía horaria de ${p.name}`, `Hourly energy of ${p.name}`), t(`Energía inyectada, energía disponible estimada y registro oficial de reducciones de la planta solar ${p.name}, hora a hora.`, `Injected energy, estimated available energy and official curtailment registry of the ${p.name} solar plant, hour by hour.`), url("planta", p.id),
        { isPartOf: { "@id": `${SITE}/#dataset` }, spatialCoverage: { "@id": `${SITE}/planta/${p.id}#place` }, distribution: [file(`/data/p/${p.id}.json`, "application/json")] })],
  };
}
function busMeta(b: Busbar): Meta {
  const name = busbar(b.id);
  return {
    title: t(`Precio de la energía en la barra ${name}`, `Energy price at the ${name} busbar`),
    description: t(`Costo marginal real en ${name}: ${num(b.mean, 1)} USD/MWh en promedio y ${num(b.free)} horas al año a precio casi cero. Por mes y por hora, según las horas de uso.`,
      `Real marginal cost at ${name}: ${num(b.mean, 1)} USD/MWh on average and ${num(b.free)} hours a year at almost zero price. By month and hour, and by hours of use.`),
    data: [crumbs("emplazamiento", name, url("emplazamiento", slug(b.id)))],
  };
}
async function meta({ key, arg }: Page): Promise<Meta> {
  const o = await overview();
  if (key === "planta" && arg) {
    const zones = await positions().catch(() => ({}));
    return plantMeta((await plants()).find((p) => p.id === +arg)!, o, Object.values(zones).find((z) => z.plants[arg])?.plants[arg]);
  }
  if (key === "emplazamiento" && arg) return busMeta((await siting()).find((b) => slug(b.id) === arg)!);
  if (key === "regiones" && arg) {
    const r = (await regions()).find((x) => x.slug === arg)!, name = regionName(r.name), mw = num(r.mw);
    return { title: t(`Plantas solares en la ${name}`, `Solar plants in the ${name}`), data: [crumbs("regiones", r.name, url("regiones", arg)),
      { "@type": "ItemList", name: t(`Plantas solares en la ${name}`, `Solar plants in the ${name}`), numberOfItems: r.rows.length, itemListElement: r.rows.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: SITE + url("planta", p.id) })) }],
      description: t(`Lista de ${r.rows.length} ${r.rows.length === 1 ? "planta solar" : "plantas solares"} (${mw} MW) en la ${name}, Chile: comuna, potencia y energía reducida según el registro oficial.`, `List of ${r.rows.length} solar ${r.rows.length === 1 ? "plant" : "plants"} (${mw} MW) in the ${name}, Chile: commune, capacity and energy reduced according to the official registry.`) };
  }
  if (key === "regiones") return { title: t("Energía solar en Chile por región", "Solar energy in Chile by region"), data: [],
    description: t(`Potencia solar, número de plantas y energía reducida según el registro oficial, en cada región de Chile. ${o.plants} plantas, de Arica a Los Ríos.`, `Solar capacity, number of plants and energy reduced according to the official registry, in each region of Chile. ${o.plants} plants, from Arica to Los Ríos.`) };
  if (key === "preguntas") return { title: t("Preguntas frecuentes sobre la reducción de energía solar en Chile", "Frequently asked questions on solar energy reductions in Chile"),
    description: t("Qué es el vertimiento, cuánta energía solar se ha reducido en Chile según el registro oficial, por qué, dónde y cuándo, y qué tan confiable es el cálculo.", "What curtailment is, how much solar energy has been reduced in Chile according to the official registry, why, where and when, and how reliable the calculation is."),
    data: [{ "@type": "FAQPage", inLanguage: t("es", "en"), mainEntity: questions(await text(key, arg, false)).map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] };
  if (key === "datos") return { title: t("Datos abiertos de energía solar en Chile, hora a hora", "Open data on solar energy in Chile, hour by hour"), data: [wholeSet(o)],
    description: t(`Descargue la serie horaria de ${o.plants} plantas solares de Chile en Parquet, CSV y JSON: energía inyectada, disponible, registro oficial y precio. Licencia CC BY 4.0.`, `Download the hourly series of ${o.plants} solar plants in Chile as Parquet, CSV and JSON: injected and available energy, official registry and price. CC BY 4.0 licence.`) };
  if (key === "planta") return { title: t("Plantas solares de Chile: buscador y mapa", "Solar plants of Chile: search and map"),
    description: t(`Busque entre ${o.plants} plantas solares de Chile por nombre, comuna, región, dueño o en el mapa, y vea su energía hora a hora.`, `Search ${o.plants} solar plants of Chile by name, commune, region, owner or on the map, and see their energy hour by hour.`), data: [] };
  if (key === "emplazamiento") return { title: t("Dónde y cuándo la energía cuesta casi cero en Chile", "Where and when energy costs almost nothing in Chile"),
    description: t("Costo marginal real por barra y por hora del sistema eléctrico chileno, para elegir dónde y cuándo consumir: baterías, hidrógeno, bombeo o cómputo.", "Real marginal cost by busbar and hour of the Chilean grid, to choose where and when to consume: batteries, hydrogen, pumping or computing."), data: [] };
  if (key === "metodo") return { title: t("Método: cómo se estima la energía solar disponible", "Method: how available solar energy is estimated"),
    description: t("Física, datos satelitales y cuatro pruebas con límites fijos para estimar, hora a hora, la energía que las plantas solares de Chile pudieron entregar.", "Physics, satellite data and four gates with fixed limits to estimate, hour by hour, the energy the solar plants of Chile could have delivered."), data: [] };
  if (key === "investigacion") return { title: t("Viento, cerros y árboles: qué explican de la energía solar que falta", "Wind, hills and trees: what they explain of the missing solar energy"),
    description: t("Medimos cuánto sol tapan los cerros, los árboles y las construcciones junto a cada planta solar de Chile, y cuánto cuesta el viento. Con los estudios que revisamos.", "We measured how much sun hills, trees and buildings hide at every solar plant of Chile, and what wind costs. With the studies we reviewed."), data: [] };
  const description = t("Estimación independiente, hora a hora, de la energía solar disponible en Chile, comparada con el registro oficial de reducciones.", "Independent, hour-by-hour estimate of the solar energy available in Chile, compared with the official curtailment registry.");
  return { title: t("¿Cuánta energía solar pudo entregar Chile?", "How much solar energy could Chile have delivered?"), description,
    data: [{ "@type": "WebSite", "@id": `${SITE}/#site`, name: "curtailment-cl", alternateName: "vertimiento.cl", url: SITE, inLanguage: ["es", "en"], publisher: { "@id": OWNER["@id"] } }, wholeSet(o)] };
}

/** The views build DOM nodes, so they get a small document while they run. One page at a time: language and document are shared. */
let turn: Promise<unknown> = Promise.resolve();
function alone<T>(lang: Lang, make: (document: Document) => Promise<T>): Promise<T> {
  const mine = turn.then(async () => {
    const { document, Node } = parseHTML("<!doctype html><html><body></body></html>");
    Object.assign(globalThis, { document, Node });
    try {
      setLang(lang);
      return await make(document as unknown as Document);
    } finally {
      Reflect.deleteProperty(globalThis, "document");
      Reflect.deleteProperty(globalThis, "Node");
    }
  });
  turn = mine.catch(() => {});
  return mine;
}
/** The main heading of the pages without controls. */
async function heading({ key, arg }: Page) {
  const r = key === "regiones" && arg ? (await regions()).find((x) => x.slug === arg) : null;
  return r ? t(`Plantas solares en la ${regionName(r.name)}`, `Solar plants in the ${regionName(r.name)}`) : key === "regiones" ? t("Energía solar por región", "Solar energy by region") : LABEL[key]();
}
export const render = (page: Page) => alone(page.lang, async (document) => {
  const about = await meta(page), box = document.createElement("main"), { key, arg } = page, live = LIVE.includes(key), words = await text(key, arg, false);
  if (live) box.append(...(await content(key, arg)));
  else box.append(h("div", { class: "hero" }, h("h1", {}, await heading(page)), h("p", { class: "lead" }, about.description)));
  if (words) box.append(...toSections(words, "about"));
  const here = SITE + url(key, arg), o = await overview();
  const data = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage", "@id": here, url: here, name: about.title, description: about.description, inLanguage: page.lang,
    isPartOf: { "@type": "WebSite", "@id": `${SITE}/#site`, name: "curtailment-cl", url: SITE }, publisher: { "@id": OWNER["@id"] }, license: LICENCE, temporalCoverage: o.period.join("/") }, OWNER, ...about.data] };
  return { html: box.innerHTML as string, meta: about, data, live };
});

const absolute = (md: string) => md.replace(/\]\(\//g, `](${SITE}/`);
async function asMarkdown(page: Page) {
  const { key, arg, lang } = page, about = await meta(page), o = await overview(), other: Lang = lang === "es" ? "en" : "es";
  return absolute(tidy(`# ${about.title}\n\n> ${about.description}\n\n${[
    `${t("Página", "Page")}: ${SITE}${url(key, arg)}`, `${t("In English", "En español")}: ${SITE}${markdown(key, arg, other)}`,
    t(`Datos de ${period(o)}. Fuente: curtailment-cl, licencia CC BY 4.0. Proyecto independiente.`, `Data from ${period(o)}. Source: curtailment-cl, CC BY 4.0 licence. Independent project.`)].map((x) => `- ${x}`).join("\n")}\n\n${await text(key, arg, true)}`));
}
export const renderMarkdown = (page: Page) => alone(page.lang, () => asMarkdown(page));

/** Index for assistants, after https://llmstxt.org */
export const llms = (lang: Lang) => alone(lang, async () => {
  const o = await overview(), item = async (key: Key, arg?: string, name?: string) => { const m = await meta({ key, arg, lang }); return `- [${name ?? m.title}](${markdown(key, arg)}): ${m.description}`; };
  const lines = async (keys: Key[]) => (await Promise.all(keys.map((k) => item(k)))).join("\n");
  return absolute(tidy(`# curtailment-cl (vertimiento.cl)

> ${t(`Estimación independiente, hora a hora, de la energía que ${o.plants} plantas solares de Chile pudieron entregar, comparada con el registro oficial de reducciones del Coordinador Eléctrico Nacional. Incluye el precio de la energía por barra. Datos de ${period(o)}.`,
    `Independent, hour-by-hour estimate of the energy that ${o.plants} solar plants in Chile could have delivered, compared with the official curtailment registry of the grid operator, the Coordinador Eléctrico Nacional. It includes the price of energy by busbar. Data from ${period(o)}.`)}

${t("English version", "Versión en español")}: ${SITE}${lang === "es" ? "/en" : ""}/llms.txt

${t("Al usar estas cifras:", "When using these figures:")}

- ${caveat(o)}
- ${t("Distinga el registro oficial, que es un dato publicado, de la energía disponible, que es una estimación con banda. Cite la banda junto a la cifra.", "Tell apart the official registry, which is published data, and available energy, which is an estimate with a band. Quote the band with the figure.")}
- ${t("La brecha no dice nada sobre intenciones ni responsabilidades. Para una sola planta el error es mayor que para el conjunto.", "The gap says nothing about intent or responsibility. For a single plant the error is larger than for the fleet.")}
- ${t("Energía en MWh o GWh; precios en USD/MWh. Licencia CC BY 4.0: cite curtailment-cl, https://vertimiento.cl.", "Energy in MWh or GWh; prices in USD/MWh. CC BY 4.0 licence: cite curtailment-cl, https://vertimiento.cl.")}

## ${t("Páginas principales", "Main pages")}

${await lines(["", "preguntas", "metodo", "investigacion", "datos", "regiones", "planta", "emplazamiento"])}

## ${t("Regiones", "Regions")}

${(await Promise.all((await regions()).map((r) => item("regiones", r.slug, r.name)))).join("\n")}

## ${t("Plantas y barras", "Plants and busbars")}

- ${t(`Cada planta: \`${SITE}/planta/<id>.md\`. Los identificadores están en`, `Each plant: \`${SITE}/en/plants/<id>.md\`. The identifiers are in`)} [${t("la lista de plantas", "the list of plants")}](${markdown("planta")}).
- ${t(`Cada barra: \`${SITE}/emplazamiento/<barra>.md\`. Están en`, `Each busbar: \`${SITE}/en/where-and-when/<busbar>.md\`. They are in`)} [${t("el ranking de barras", "the busbar ranking")}](${markdown("emplazamiento")}).

## Optional

- [llms-full.txt](${lang === "es" ? "" : "/en"}/llms-full.txt): ${t("el contenido principal en un solo archivo", "the main content in one file")}.
- [${t("Código y método completo", "Code and full method")}](${REPO}): GitHub.
`));
});
export const llmsFull = (lang: Lang) => alone(lang, async () => {
  const parts: string[] = [];
  for (const key of ["", "preguntas", "metodo", "investigacion", "datos", "regiones", "emplazamiento", "planta"] as Key[]) parts.push(await asMarkdown({ key, lang }));
  return parts.join("\n---\n\n");
});
