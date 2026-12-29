import "@fontsource-variable/geist/wght.css";
import "./style.css";
import { getLang, h, s, setLang, t, type Child } from "./dom";
import { isTechnical, onDepth, setTechnical } from "./depth";
import { overviewView } from "./overview";
import { plantView } from "./plant";
import { sitingView } from "./siting";
import { methodView } from "./method";
import { researchView } from "./research";

const routes: Record<string, { label: () => string; view: (...a: string[]) => Promise<Child[]> }> = {
  "": { label: () => t("Resumen", "Overview"), view: overviewView },
  planta: { label: () => t("Plantas", "Plants"), view: plantView },
  emplazamiento: { label: () => t("Dónde y cuándo", "Where and when"), view: sitingView },
  metodo: { label: () => t("Método", "Method"), view: methodView },
  investigacion: { label: () => t("Investigación", "Research"), view: researchView },
};
/** A sun split by a day curve: above, what the sun allowed; below, what reached the grid. Same drawing as public/icon.svg. */
const logo = () => s("svg", { viewBox: "0 0 32 32", "aria-hidden": "true" },
  s("path", { fill: "var(--sun)", d: "M2 14.5a14 14 0 0 1 28 0c-5 0-6.500-4-12-4S8 14.500 2 14.500Z" }),
  s("path", { fill: "var(--ink)", d: "M2.100 17.500C9 17.500 11.500 13.500 18 13.500s7 4 11.900 4a14 14 0 0 1-27.800 0Z" }));
/** Opens or folds every technical detail of the page. It sits under the title, only where there is something to open. */
function depthButton() {
  const label = () => (isTechnical() ? t("Volver a la vista simple", "Back to the simple view") : t("Abrir todo el detalle técnico", "Open all the technical detail"));
  const button = h("button", { id: "depth", class: "link", click: () => { setTechnical(!isTechnical()); button.textContent = label(); } }, label());
  return button;
}
const main = h("main", { id: "main", tabindex: -1 });
const bar = h("header", { class: "top" });
const foot = h("footer", { class: "foot" });
const skip = h("a", { class: "skip", href: "#main", click: (e: Event) => { e.preventDefault(); main.focus(); } });
document.getElementById("app")!.append(skip, bar, main, foot);

let shown = 0;
async function render(moved = false) {
  const turn = ++shown;
  const [path = "", ...args] = location.hash.replace(/^#\/?/, "").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const key = Object.hasOwn(routes, path) ? path : "", route = routes[key], other = getLang() === "es" ? "en" : "es";
  document.documentElement.lang = getLang();
  document.title = `${key ? route.label() : t("¿Cuánta energía solar pudo entregar Chile?", "How much solar energy could Chile have delivered?")} | curtailment-cl`;
  skip.textContent = t("Saltar al contenido", "Skip to content");
  bar.replaceChildren(h("div", {}, h("a", { class: "brand", href: "#/", "aria-label": t("curtailment-cl, inicio", "curtailment-cl, home") }, logo()),
    h("nav", { "aria-label": t("Secciones", "Sections") }, Object.entries(routes).map(([k, r]) =>
      h("a", { href: `#/${k}`, "aria-current": k === key ? "page" : null }, r.label()))),
    h("button", { id: "lang", lang: other, click: () => { setLang(other); void render().then(() => document.getElementById("lang")?.focus()); } }, other === "en" ? "English" : "Español")));
  foot.replaceChildren(h("div", {}, h("p", {}, t("Proyecto independiente y de código abierto. No tiene relación con el Coordinador Eléctrico Nacional.", "Independent, open-source project. Not affiliated with the Coordinador Eléctrico Nacional.")),
    h("p", {}, h("a", { href: "https://github.com/Schuchhardt/curtailment-cl" }, t("Código y método en GitHub", "Code and method on GitHub")), t(". Datos: Coordinador, Open-Meteo, NSRDB y NASA POWER.", ". Data: Coordinador, Open-Meteo, NSRDB and NASA POWER."))));
  main.setAttribute("aria-busy", "true");
  onDepth(null);
  let content: Child[];
  try {
    content = await route.view(...args);
  } catch {
    content = [h("h1", {}, t("No se pudieron cargar los datos", "The data could not be loaded")),
      h("p", {}, t("Revise la conexión e intente otra vez.", "Check the connection and try again.")), h("button", { click: () => render() }, t("Reintentar", "Try again"))];
  }
  if (turn !== shown) return;
  main.replaceChildren(...content.filter((c): c is Node => c instanceof Node));
  if (main.querySelector("details.deep")) main.querySelector(":scope > .hero")?.after(depthButton());
  main.removeAttribute("aria-busy");
  if (moved) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  main.querySelector("[data-start]")?.scrollIntoView();
}
addEventListener("hashchange", () => render(true));
void render();
