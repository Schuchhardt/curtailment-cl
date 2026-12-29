/** The content of each page. The server writes it as HTML and the browser builds it again with its controls alive. */
import { h, t, type Child } from "./dom";
import { isTechnical, setTechnical } from "./depth";
import type { Key } from "./links";
import { methodView } from "./method";
import { overviewView } from "./overview";
import { plantView } from "./plant";
import { researchView } from "./research";
import { sitingView } from "./siting";

const VIEWS: Partial<Record<Key, (arg?: string) => Promise<Child[]>>> = { "": overviewView, planta: plantView, emplazamiento: sitingView, metodo: methodView, investigacion: researchView };

/** Opens or folds every technical detail of the page. It sits under the title, only where there is something to open. */
function depthButton() {
  const label = () => (isTechnical() ? t("Volver a la vista simple", "Back to the simple view") : t("Abrir todo el detalle técnico", "Open all the technical detail"));
  const button = h("button", { id: "depth", class: "link", click: () => { setTechnical(!isTechnical()); button.textContent = label(); } }, label());
  return button;
}
export async function content(key: Key, arg?: string): Promise<Element[]> {
  const parts = (await VIEWS[key]!(arg)).filter((c): c is Element => c instanceof Node);
  const hero = parts.findIndex((e) => e.classList.contains("hero"));
  if (hero >= 0 && parts.some((e) => e.matches("details.deep") || e.querySelector("details.deep"))) parts.splice(hero + 1, 0, depthButton());
  return parts;
}
