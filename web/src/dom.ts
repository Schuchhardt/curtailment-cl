/** Element builders, language and number formats. Data only ever reaches the page as text nodes or attributes. */
export type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: any) => void)>;

function build<T extends Element>(el: T, attrs: Attrs, children: Child[]): T {
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "function") el.addEventListener(k, v as EventListener);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, String(v));
  }
  add(el, children);
  return el;
}

export function add(el: Element, children: Child[]) {
  for (const c of children) {
    if (Array.isArray(c)) add(el, c);
    else if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  }
}

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]) =>
  build(document.createElement(tag), attrs, children);

export const s = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]) =>
  build(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs, children);

export type Lang = "es" | "en";
/** True while the page is being written on the server: nothing to click, measure or animate. */
export const SERVER = import.meta.env.SSR;
let lang: Lang = !SERVER && document.documentElement.lang === "en" ? "en" : "es";
export const getLang = () => lang;
/** For the server. In the browser the address decides. */
export const setLang = (l: Lang) => { lang = l; };
/** Both languages stand side by side at the place of use. */
export const t = (es: string, en: string) => (lang === "es" ? es : en);

const locale = () => (lang === "es" ? "es-CL" : "en-US");
export function num(v: number | null | undefined, digits = 0): string {
  if (v == null) return "–";
  const o = { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "always" } as unknown as Intl.NumberFormatOptions;
  return new Intl.NumberFormat(locale(), o).format(+v.toFixed(digits) === 0 ? 0 : v).replace("-", "−");
}
export const pct = (v: number, digits = 0) => `${num(v * 100, digits)} %`;
/** MWh to GWh. */
export const gwh = (mwh: number, digits = 0) => num(mwh / 1000, digits);
export const range = (lo: string, hi: string) => t(`${lo} a ${hi}`, `${lo} to ${hi}`);

const date = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale(), { ...o, timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
export const monthName = (m: string) => date(`${m}-01`, { month: "long", year: "numeric" });
export const monthShort = (m: string) => date(`${m}-01`, { month: "short" }).slice(0, 3);
export const dayName = (d: string) => date(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** "D.ALMAGRO_____110" -> "D.ALMAGRO 110 kV" */
export const busbar = (id: string | null) => (id ?? t("barra no informada", "busbar not stated")).replace(/_+(\d+)$/, " $1 kV").replace(/_+/g, " ");
