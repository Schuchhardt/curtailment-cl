import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/outfit/wght.css";
import "./style.css";
import { getLang, h, setLang, t, type Child } from "./dom";
import { overviewView } from "./overview";
import { plantView } from "./plant";
import { sitingView } from "./siting";
import { methodView } from "./method";

const routes: Record<string, { label: () => string; view: (...a: string[]) => Promise<Child[]> }> = {
  "": { label: () => t("Resumen", "Overview"), view: overviewView },
  planta: { label: () => t("Plantas", "Plants"), view: plantView },
  emplazamiento: { label: () => t("Dónde y cuándo", "Where and when"), view: sitingView },
  metodo: { label: () => t("Método", "Method"), view: methodView },
};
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
  document.title = `${route.label()} | curtailment-cl`;
  skip.textContent = t("Saltar al contenido", "Skip to content");
  bar.replaceChildren(h("div", {}, h("a", { class: "brand", href: "#/" }, "curtailment-cl"),
    h("nav", { "aria-label": t("Secciones", "Sections") }, Object.entries(routes).map(([k, r]) =>
      h("a", { href: `#/${k}`, "aria-current": k === key ? "page" : null }, r.label()))),
    h("button", { id: "lang", lang: other, click: () => { setLang(other); void render().then(() => document.getElementById("lang")?.focus()); } }, other === "en" ? "English" : "Español")));
  foot.replaceChildren(h("div", {}, h("p", {}, t("Proyecto independiente y de código abierto. No tiene relación con el Coordinador Eléctrico Nacional.", "Independent, open-source project. Not affiliated with the Coordinador Eléctrico Nacional.")),
    h("p", {}, h("a", { href: "https://github.com/Schuchhardt/curtailment-cl" }, t("Código y método en GitHub", "Code and method on GitHub")), t(". Datos: Coordinador, Open-Meteo y NASA POWER.", ". Data: Coordinador, Open-Meteo and NASA POWER."))));
  main.setAttribute("aria-busy", "true");
  let content: Child[];
  try {
    content = await route.view(...args);
  } catch {
    content = [h("h1", {}, t("No se pudieron cargar los datos", "The data could not be loaded")),
      h("p", {}, t("Revise la conexión e intente otra vez.", "Check the connection and try again.")), h("button", { click: () => render() }, t("Reintentar", "Try again"))];
  }
  if (turn !== shown) return;
  main.replaceChildren(...content.filter((c): c is Node => c instanceof Node));
  main.removeAttribute("aria-busy");
  if (moved) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  main.querySelector("[data-start]")?.scrollIntoView();
}
addEventListener("hashchange", () => render(true));
void render();
