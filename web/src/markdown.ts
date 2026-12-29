/** The texts for readers and machines are written once, in a small part of Markdown: ##, ###, paragraphs, lists, tables, **bold** and [links](/).
 * Runs on the server only. */
import { table } from "./chart";
import { h, type Child } from "./dom";

const inline = (x: string): Child[] => x.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`)/).map((p): Child => {
  const link = /^\[([^\]]+)\]\(((?:\/|https:\/\/|#)[^)\s]*)\)$/.exec(p);
  return link ? h("a", { href: link[2] }, link[1]) : p.startsWith("**") ? h("strong", {}, p.slice(2, -2)) : p.startsWith("`") ? h("code", {}, p.slice(1, -1)) : p;
});
const cells = (row: string) => row.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function toNodes(md: string): Element[] {
  let title = "";
  return md.trim().split(/\n{2,}/).map((block) => {
    const lines = block.split("\n"), head = /^(##+) (.+)$/.exec(block);
    if (head) { title = head[2]; return h(head[1].length === 2 ? "h2" : "h3", {}, title); }
    if (lines[0].startsWith("|")) return table(title, cells(lines[0]), lines.slice(2).map((r) => cells(r).map(inline)));
    if (lines[0].startsWith("- ")) return h("ul", {}, lines.map((l) => h("li", {}, inline(l.slice(2)))));
    return h("p", {}, inline(lines.join(" ")));
  });
}
/** One <section> for each ## heading. */
export function toSections(md: string, id: string): Element[] {
  return md.trim().split(/\n(?=## )/).map((part, i) => h("section", { class: "text", id: i ? null : id }, toNodes(part)));
}
export const mdTable = (head: string[], rows: (string | number)[][]) =>
  [head, head.map(() => "---"), ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");

/** Prose already written as a view, back to Markdown. */
export function fromNode(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  const e = node as Element, tag = e.tagName?.toLowerCase(), inside = () => [...e.childNodes].map(fromNode).join("");
  if (tag === "h2" || tag === "h3") return `\n\n${tag === "h2" ? "##" : "###"} ${inside()}\n\n`;
  if (tag === "p") return `\n\n${inside().trim()}\n\n`;
  if (tag === "li") return `- ${inside().trim()}\n`;
  if (tag === "a") return `[${inside()}](${e.getAttribute("href")})`;
  if (tag === "strong") return `**${inside()}**`;
  return tag === "svg" ? "" : inside();
}
export const tidy = (md: string) => `${md.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
/** Questions and answers as plain text, for structured data. */
export function questions(md: string): { q: string; a: string }[] {
  return [...md.matchAll(/^### (.+\?)\n\n([\s\S]*?)(?=\n\n##|$(?![\s\S]))/gm)].map((m) => ({ q: m[1],
    a: m[2].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`]/g, "").replace(/\s+/g, " ").trim() }));
}
