/** Server side: every page of the site, its title and description, and its content as HTML. */
import { parseHTML } from "linkedom";
import { overview, plants, siting, type Busbar, type Plant } from "./data";
import { busbar, monthName, num, setLang, t, type Lang } from "./dom";
import { KEYS, slug, url, type Key } from "./links";
import { content } from "./views";

export const SITE = "https://vertimiento.cl";
export interface Page { key: Key; arg?: string; lang: Lang }
export interface Meta { title: string; description: string; data: object[] }

export async function pages(): Promise<Page[]> {
  const args: Record<Key, string[]> = { "": [], metodo: [], investigacion: [], planta: (await plants()).map((p) => String(p.id)), emplazamiento: (await siting()).map((b) => slug(b.id)) };
  return KEYS.flatMap((key) => (["es", "en"] as const).flatMap((lang) => [{ key, lang }, ...args[key].map((arg) => ({ key, lang, arg }))]));
}

const LABEL: Record<Key, () => string> = {
  "": () => t("Resumen", "Overview"), planta: () => t("Plantas", "Plants"), emplazamiento: () => t("Dónde y cuándo", "Where and when"), metodo: () => t("Método", "Method"),
  investigacion: () => t("Investigación", "Research"),
};
export const label = (key: Key, lang: Lang) => { setLang(lang); return LABEL[key](); };

const RELEASE = "https://github.com/Schuchhardt/curtailment-cl/releases";
const crumbs = (key: Key, name: string, here: string) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
  { "@type": "ListItem", position: 1, name: LABEL[key](), item: SITE + url(key) }, { "@type": "ListItem", position: 2, name, item: SITE + here }] });

function plantMeta(p: Plant, period: string): Meta {
  const where = `${p.commune}, ${p.region}`;
  return {
    title: t(`${p.name}, planta solar en ${p.commune}`, `${p.name}, solar plant in ${p.commune}`),
    description: t(`Planta solar de ${num(p.mw, 1)} MW en ${where}. Energía inyectada y energía que el sol permitía, hora a hora, ${period}. `, `Solar plant of ${num(p.mw, 1)} MW in ${where}. Energy injected and energy the sun allowed, hour by hour, ${period}. `)
      + (p.in_registry ? t(`El registro oficial anota ${num(p.registry / 1e3, 1)} GWh reducidos.`, `The official registry records ${num(p.registry / 1e3, 1)} GWh curtailed.`) : t("No figura en el registro oficial de reducciones.", "Not in the official curtailment registry.")),
    data: [crumbs("planta", p.name, url("planta", p.id))],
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
  const o = await overview(), period = t(`${monthName(o.months[0])} a ${monthName(o.months.at(-1)!)}`, `${monthName(o.months[0])} to ${monthName(o.months.at(-1)!)}`);
  if (key === "planta" && arg) return plantMeta((await plants()).find((p) => p.id === +arg)!, period);
  if (key === "emplazamiento" && arg) return busMeta((await siting()).find((b) => slug(b.id) === arg)!);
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
    data: [{ "@context": "https://schema.org", "@type": "WebSite", name: "curtailment-cl", url: SITE, inLanguage: ["es", "en"] },
      { "@context": "https://schema.org", "@type": "Dataset", name: t("Energía solar disponible en Chile, hora a hora", "Solar energy available in Chile, hour by hour"), description, url: SITE + url(""),
        license: "https://creativecommons.org/licenses/by/4.0/", isAccessibleForFree: true, creator: { "@type": "Organization", name: "curtailment-cl", url: SITE },
        temporalCoverage: o.period.join("/"), spatialCoverage: { "@type": "Place", name: "Chile" },
        distribution: [{ "@type": "DataDownload", encodingFormat: "application/vnd.apache.parquet", contentUrl: RELEASE }] }] };
}

/** The views build DOM nodes, so they get a small document while they run. One page at a time: language and document are shared. */
let turn: Promise<unknown> = Promise.resolve();
export function render(page: Page): Promise<{ html: string; meta: Meta }> {
  const run = async () => {
    const { document, Node } = parseHTML("<!doctype html><html><body></body></html>");
    Object.assign(globalThis, { document, Node });
    try {
      setLang(page.lang);
      const about = await meta(page), box = document.createElement("main");
      box.append(...(await content(page.key, page.arg)));
      return { html: box.innerHTML as string, meta: about };
    } finally {
      Reflect.deleteProperty(globalThis, "document");
      Reflect.deleteProperty(globalThis, "Node");
    }
  };
  const mine = turn.then(run);
  turn = mine.catch(() => {});
  return mine;
}
