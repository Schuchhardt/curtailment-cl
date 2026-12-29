/** In the browser: the page arrives complete from the server, and this builds it again with charts at their real width and live controls. */
import { h, t } from "./dom";
import { fromHash, type Key } from "./links";
import { content } from "./views";

const main = document.getElementById("main")!, old = fromHash(location.hash);
async function start() {
  try {
    const fresh = await content(main.dataset.view as Key, main.dataset.arg);
    // Whoever was already typing or had unfolded something keeps it
    const busy = document.activeElement, typed = busy instanceof HTMLInputElement && busy.type === "text" ? busy.value : null, before = typed !== null && typed !== (busy as HTMLInputElement).defaultValue;
    const open = [...main.querySelectorAll("details")].map((d) => d.open);
    // The text at the end has no controls, so it stays as the server wrote it
    main.replaceChildren(...fresh, ...main.querySelectorAll(":scope > .text"));
    const folds = [...main.querySelectorAll("details")];
    if (folds.length === open.length) folds.forEach((d, i) => { d.open ||= open[i]; });
    main.dataset.ready = "";
    const same = busy?.id && busy.id !== "main" ? document.getElementById(busy.id) : null;
    if (same && same !== busy) {
      same.focus({ preventScroll: true });
      if (before && same instanceof HTMLInputElement) { same.value = typed; same.dispatchEvent(new Event("input")); }
    } else if (!location.hash && scrollY === 0) main.querySelector("[data-start]")?.scrollIntoView();
  } catch {
    // What the server wrote stays readable
    main.querySelector("#offline")?.remove();
    main.prepend(h("p", { id: "offline", class: "banner", role: "status" }, t("No se pudieron cargar los datos para usar los controles. ", "The data for the controls could not be loaded. "), h("button", { click: start }, t("Reintentar", "Try again"))));
  }
}
if (old) location.replace(old);
else void start();
addEventListener("hashchange", () => { const to = fromHash(location.hash); if (to) location.replace(to); });
// The other language keeps the chosen day
document.getElementById("lang")?.addEventListener("click", (e) => { (e.currentTarget as HTMLAnchorElement).search = location.search; });
