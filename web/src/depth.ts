/** Two depths of reading: the simple layer is always on screen, the technical one unfolds under each picture. Also motion on entry. */
import { h, SERVER, t, type Child } from "./dom";

let technical = !SERVER && localStorage.getItem("detail") === "1";
export const isTechnical = () => technical;
let listener: (() => void) | null = null;
/** Called when the depth changes. One at a time: the view on screen. */
export const onDepth = (f: (() => void) | null) => { listener = f; };
export function setTechnical(v: boolean) {
  technical = v;
  localStorage.setItem("detail", v ? "1" : "0");
  document.querySelectorAll<HTMLDetailsElement>("details.deep").forEach((d) => { d.open = v; });
  listener?.();
}
/** Technical detail under a simple picture: folded, or open when the reader asked for everything. */
export const deep = (label: string, ...children: Child[]) =>
  h("details", { class: "deep", open: technical }, h("summary", {}, h("b", {}, t("Detalle técnico", "Technical detail")), h("span", {}, label)), h("div", { class: "deep-body" }, children));

export const calm = () => SERVER || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Adds `seen` the first time the element enters the screen; `live` while it stays there. */
export function onView<T extends Element>(el: T): T {
  if (calm()) { el.classList.add("seen"); return el; }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) el.classList.add("seen");
    el.classList.toggle("live", e.isIntersecting);
  }, { threshold: 0.2 }).observe(el);
  return el;
}
