/** Address of every page, in both languages. Spanish lives at the root and English under /en. */
import { getLang, type Lang } from "./dom";

export type Key = "" | "planta" | "emplazamiento" | "metodo" | "investigacion" | "regiones" | "preguntas" | "datos";
const PATHS: Record<Key, Record<Lang, string>> = {
  "": { es: "", en: "" }, planta: { es: "planta", en: "plants" },
  emplazamiento: { es: "emplazamiento", en: "where-and-when" }, metodo: { es: "metodo", en: "method" },
  investigacion: { es: "investigacion", en: "research" },
  regiones: { es: "regiones", en: "regions" }, preguntas: { es: "preguntas", en: "questions" }, datos: { es: "datos", en: "open-data" },
};
export const KEYS = Object.keys(PATHS) as Key[];
/** The menu at the top, and the groups at the foot of the page. */
export const MENU: Key[] = ["", "planta", "regiones", "metodo", "investigacion", "datos", "emplazamiento"];
export const GROUPS: [es: string, en: string, keys: Key[]][] = [["Explorar", "Explore", ["", "planta", "regiones"]], ["Investigación", "Research", ["metodo", "investigacion", "preguntas"]],
  ["Datos abiertos", "Open data", ["datos"]], ["Otros análisis", "Other analyses", ["emplazamiento"]]];
/** Pages with controls. The others are plain text. */
export const LIVE = KEYS.slice(0, 5);
/** The path without its first slash. */
export const path = (key: Key, arg?: string | number, lang: Lang = getLang()) => [lang === "en" && "en", PATHS[key][lang], arg].filter(Boolean).join("/");
export const url = (key: Key, arg?: string | number, lang?: Lang) => `/${path(key, arg, lang)}`;
/** The same page as Markdown: /planta/2108.md, and /index.md for the home page. */
export const markdown = (key: Key, arg?: string | number, lang?: Lang) => `/${path(key, arg, lang) || "index"}.md`;
/** "D.ALMAGRO_____110" -> "d-almagro-110" */
export const slug = (busbar: string) => busbar.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Addresses of the first version of the site: #/planta/2108/2026-10-20 */
export function fromHash(hash: string): string | null {
  const [key, arg, day] = hash.replace(/^#\//, "").split("/");
  if (!hash.startsWith("#/") || !key || !KEYS.includes(key as Key)) return null;
  let name = arg ?? "";
  try { name = decodeURIComponent(name); } catch { /* kept as it came */ }
  return url(key as Key, key === "emplazamiento" ? slug(name) : name.replace(/\D/g, "")) + (day && /^\d{4}-\d\d-\d\d$/.test(day) ? `?dia=${day}` : "");
}
