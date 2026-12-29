// Check of the HTML written by the build, without a browser: npm run build && node test/pages.mjs
// What a search engine reads: content, one main heading, own title and description, addresses that exist.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { parseHTML } from "linkedom";

const dist = new URL("../dist/", import.meta.url).pathname, SITE = "https://vertimiento.cl";
const files = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith(".html") && f !== "404.html");
const address = (f) => `/${f.replace(/\.html$/, "")}`.replace(/^\/index$/, "/");
const all = new Set(files.map(address)), titles = new Map(), texts = new Map();
const json = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8"));
const plants = new Map(json("plants.json").map((p) => [String(p.id), p]));
const regions = new Set([...plants.values()].map((p) => p.region)).size;
assert.equal(files.length, 2 * (8 + plants.size + json("siting.json").length + regions));

for (const f of files) {
  const { document } = parseHTML(readFileSync(dist + f, "utf8")), here = address(f), get = (q, a) => document.querySelector(q)?.getAttribute(a);
  const title = document.querySelector("title").textContent, lang = here === "/en" || here.startsWith("/en/") ? "en" : "es";
  assert.equal(document.documentElement.lang, lang, here);
  assert.equal(document.querySelectorAll("h1").length, 1, `${here}: main headings`);
  assert(document.querySelector("main").textContent.length > 400, `${here}: almost empty`);
  assert(!/undefined|NaN|\[object/.test(document.querySelector("main").textContent + title), `${here}: broken text`);
  assert.equal(get("link[rel=canonical]", "href"), SITE + here);
  const about = get("meta[name=description]", "content");
  assert(about.length > 60 && about.length < 260, `${here}: description of ${about.length}`);
  for (const l of ["es", "en"]) assert(all.has(new URL(get(`link[hreflang=${l}]`, "href")).pathname), `${here}: ${l} version missing`);
  assert.equal(get(`link[hreflang=${lang}]`, "href"), SITE + here);
  const graph = JSON.parse(document.querySelector("script[type='application/ld+json']").textContent)["@graph"];
  assert.equal(graph[0].url, SITE + here);
  for (const x of graph.filter((e) => e["@type"] === "Dataset")) assert(x.description.length >= 50 && x.license && x.distribution.length, `${here}: incomplete dataset`);
  const faq = graph.find((e) => e["@type"] === "FAQPage");
  if (faq) assert(faq.mainEntity.length >= 8 && faq.mainEntity.every((q) => q.name && q.acceptedAnswer.text.length > 30), `${here}: empty answers`);
  if (!/method|metodo/.test(here)) assert(document.querySelector("main .text h3, main .text table"), `${here}: no plain answers`);
  // The same page for assistants
  const md = new URL(get("link[type='text/markdown']", "href")).pathname, words = readFileSync(dist + md, "utf8");
  assert(words.startsWith("# ") && words.includes(`${SITE}${here}`) && words.length > 700, `${md}: poor`);
  assert(!/undefined|NaN|\[object|<!--|null/.test(words), `${md}: broken text`);
  assert(!/\]\(\//.test(words), `${md}: relative link`);
  for (const [, to] of words.matchAll(/\]\(https:\/\/vertimiento\.cl([^)]*)\)/g)) assert(existsSync(dist + to) || all.has(to || "/"), `${md}: dead link ${to}`);
  for (const a of document.querySelectorAll("a[href^='/']")) assert(all.has(a.getAttribute("href")), `${here}: dead link ${a.getAttribute("href")}`);
  for (const a of document.querySelectorAll("main a[href^='#']")) assert(document.getElementById(a.getAttribute("href").slice(1)), `${here}: dead anchor`);
  const id = here.match(/\/(?:planta|plants)\/(\d+)$/)?.[1];
  if (id) assert.equal(document.querySelector("h1").textContent, plants.get(id).name);
  titles.set(title, [...(titles.get(title) ?? []), here]);
  texts.set(here, document.querySelectorAll("main a[href*='/plan']").length);
}
const same = [...titles.values()].filter((x) => x.length > 1);
assert.deepEqual(same, [], "pages with the same title");
assert(texts.get("/planta") >= plants.size, "the index of plants links to all of them");
const listed = [...readFileSync(`${dist}sitemap.xml`, "utf8").matchAll(/<loc>([^<]+)/g)].map((m) => new URL(m[1]).pathname);
assert.deepEqual(listed.sort(), [...all].sort());
for (const f of ["llms.txt", "en/llms.txt", "llms-full.txt", "en/llms-full.txt"]) {
  const x = readFileSync(dist + f, "utf8");
  assert(x.startsWith("# ") && !/undefined|NaN|\[object/.test(x), f);
  for (const [, to] of x.matchAll(/\]\(https:\/\/vertimiento\.cl([^)]*)\)/g)) assert(existsSync(dist + to) || all.has(to || "/"), `${f}: dead link ${to}`);
}
// A crawler that runs the page must be able to read its data
assert(!/^Disallow: \/./m.test(readFileSync(`${dist}robots.txt`, "utf8")));
assert(existsSync(`${dist}404.html`) && existsSync(`${dist}robots.txt`));
console.log(`${files.length} pages ok`);
