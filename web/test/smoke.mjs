// Browser check of the built site: npm run build && npm test [screenshot folder]
// Phone and desktop, light and dark, both languages: no console errors, no page scroll sideways, first load under 500 KB,
// and the values on screen equal the parquet files. Needs playwright (local or global) and uv.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { preview } from "astro";

const root = new URL("../..", import.meta.url).pathname;
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch {
  playwright = require(`${execFileSync("npm", ["root", "-g"]).toString().trim()}/playwright`);
}
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

// Reference values straight from the source: the busiest registry hour of a plant, and the fleet totals.
const ref = JSON.parse(execFileSync("uv", ["run", "-q", "python", "-c", `
import json, pandas as pd
from curtailment_cl import dataset, findings
from curtailment_cl.gates import join
h, p = dataset.read()
x = h.loc[h.registry_mwh.where((h.status == "registry") & h.available_mwh.notna()).idxmax()]
d = join(h, p, drop=findings.UNREAD); del h; r = d[(d.status == "registry") & d.comparable]
print(json.dumps({**{k: round(float(x[k]), 3) for k in ("injected_mwh","available_mwh","available_low_mwh","available_high_mwh","registry_mwh","price_usd_mwh")},
  "id": int(x.plant_id), "date": x.date, "hour": int(x.hour), "registry": r.registry_mwh.sum()/1e3, "gap": findings.registry_hours(d)["physical_gap_bias_corrected_gwh"],
  "zero": findings.unregistered(d)["curtailable"]["gap_gwh"], "by_plant": {v["plant_id"]: [v["registry_gwh"], v["physical_gap_registry_gwh"], v["unregistered_gap_gwh"]] for v in findings.by_plant(d)}}))
`], { cwd: root }).toString());

const server = await preview({ root: `${root}web`, server: { port: 4173 }, logLevel: "error" });
const url = `http://localhost:${server.port}/`;
const browser = await playwright.chromium.launch();
const fmt = (v, k) => new Intl.NumberFormat("es-CL", { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: "always" }).format(v).replace("-", "−");
const problems = [];
const pages = { resumen: "", planta: "planta", dia: `planta/${ref.id}?dia=${ref.date}`, emplazamiento: "emplazamiento", metodo: "metodo", investigacion: "investigacion" };

for (const [size, viewport] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 900 } }))
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport, colorScheme, hasTouch: size === "phone", locale: "es-CL" });
    const page = await context.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`${size} console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${size} error: ${e}`));
    const sizes = [];
    page.on("response", (r) => { sizes.push(r.body().then((b) => b.length, () => 0)); });
    for (const [name, path] of Object.entries(pages)) {
      await page.goto(`${url}${path}`);
      await page.waitForSelector("main[data-ready] h1");
      await page.waitForFunction(() => !document.querySelector("[aria-busy]"));
      await page.waitForLoadState("networkidle");
      if (name === "resumen" && size === "phone" && colorScheme === "light") {
        const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
        console.log(`first load ${(bytes / 1024).toFixed(0)} KB uncompressed`);
        assert(bytes < 500 * 1024);
      }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) problems.push(`${size} ${name}: page is ${over}px too wide`);
      if (shots) await page.screenshot({ path: `${shots}/${size}-${colorScheme}-${name}.png`, fullPage: true });
    }
    await context.close();
  }

const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "es-CL" });
page.on("pageerror", (e) => problems.push(String(e)));
await page.goto(url);
await page.waitForSelector("main[data-ready]");
// The technical layer starts folded, one button opens all of it and the choice is remembered
assert.equal(await page.locator("details.deep[open]").count(), 0);
assert(await page.locator("details.deep").count() >= 3);
await page.locator("#depth").click();
assert.equal(await page.locator("details.deep:not([open])").count(), 0);
await page.reload();
await page.locator("details.deep[open]").first().waitFor();
await page.locator("#depth").click();
assert.equal(await page.locator("details.deep[open]").count(), 0);
// The historical series shows its own totals and every period, published or not
const past = await (await fetch(`${url}history.json`)).json(), section = await page.locator("#history").textContent();
assert(section.includes(`${fmt(past.registry / 1e3, 0)} GWh`) && section.includes(`${fmt(past.gap.gap / 1e3, 0)} GWh`));
assert.equal(await page.locator("#history details.deep tbody tr").count(), past.years.length);
const values = await page.locator(".figure .value").allTextContents();
assert.equal(values[0], `${fmt(ref.registry, 0)} GWh`);
assert.equal(values[1], `${fmt(ref.gap, 0)} GWh`);
assert.equal(values[2], `${fmt(ref.zero, 0)} GWh`);

// The study of wind and surroundings: its figures are those of its own file, and each plant shows its horizon
const study = await (await fetch(`${url}research.json`)).json(), sites = await (await fetch(`${url}surroundings.json`)).json();
await page.goto(`${url}investigacion`);
await page.waitForSelector("main[data-ready]");
const told = await page.locator("main").textContent();
assert(told.includes(`unos ${fmt(study.wind.gap.explained_gwh, 0)} (`) && told.includes(fmt(study.candidates.L.plant.mae, 2)));
assert.equal(await page.locator("main svg.plot").count(), 2);
const [siteId, site] = Object.entries(sites).find(([id, x]) => ref.by_plant[id] && x.hl >= 0.1) ?? [];
if (siteId && (await (await fetch(`${url}positions.json`)).text()).includes(`"${siteId}"`)) {
  await page.goto(`${url}planta/${siteId}`);
  await page.waitForSelector("main[data-ready]");
  assert((await page.locator("#around").textContent()).includes(`los cerros le quitan ${fmt(site.hl, 1)} %`));
}

// Hour table and tooltip, reached with the keyboard alone
await page.goto(`${url}#/planta/${ref.id}/${ref.date}`);      // an address of the first version of the site still arrives
await page.waitForURL(`${url}planta/${ref.id}?dia=${ref.date}`);
await page.waitForFunction(() => document.querySelector("main[data-ready]") && !document.querySelector("[aria-busy]"));
await page.locator(".slot summary").click();
const cells = await page.locator(".slot tbody tr").nth(ref.hour - 1).locator("td").allTextContents();
// The site rebuilds the band from values stored to the kWh, so its edges can round to the next hundredth; the estimate is exact
const [best, ...edges] = cells[1].match(/[\d.,]+/g), near = (text, v) => Math.abs(+text.replaceAll(".", "").replace(",", ".") - v) < 0.011;
assert.equal(best, fmt(ref.available_mwh, 2));
assert(edges.length === 2 && near(edges[0], ref.available_low_mwh) && near(edges[1], ref.available_high_mwh), `band: ${cells[1]}`);
assert.deepEqual([cells[2], cells[3], cells[6]], [fmt(ref.injected_mwh, 2), fmt(ref.registry_mwh, 2), fmt(ref.price_usd_mwh, 1)]);
await page.locator(".slot svg.plot").focus();
await page.keyboard.press("ArrowRight");
const steps = ref.hour - 1 - 12;
for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps < 0 ? "ArrowLeft" : "ArrowRight");
assert((await page.locator(".slot .tip").textContent()).includes(`${fmt(ref.registry_mwh, 2)} MWh`));
console.log(`plant ${ref.id}, ${ref.date} hour ${ref.hour}: screen = parquet = ${cells.join(" | ")}`);

// Search and choose with the keyboard; next day; language; unknown plant; markup in data stays text
const target = Object.keys(ref.by_plant).find((id) => +id !== ref.id);
const before = await page.locator(".plant-head .h2").textContent();
await page.waitForSelector("main[data-ready]");
await page.locator("#plant-search").focus();
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForFunction((n) => document.querySelector(".plant-head .h2")?.textContent !== n, before);
await page.goto(`${url}planta/${target}?dia=${ref.date}`);
await page.waitForFunction((id) => location.pathname.includes(id) && document.querySelector("main[data-ready]") && !document.querySelector("[aria-busy]"), target);
await page.getByLabel("Día anterior").click();
await page.waitForFunction((d) => document.querySelector("#day").value < d, ref.date);
await page.locator("#lang").click();
await page.getByText("Plant explorer", { exact: true }).waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
assert(new URL(page.url()).searchParams.get("dia"), "the day is lost with the language");
await page.waitForSelector("main[data-ready]");
assert.equal((await page.goto(`${url}planta/999999`)).status(), 404);
await page.getByText("Página no encontrada").first().waitFor();
await page.goto(`${url}en/where-and-when`);
await page.waitForSelector("main[data-ready]");
await page.locator("#hours").focus();
await page.keyboard.press("End");
await page.getByText("24 h a day", { exact: false }).first().waitFor();

// Map of plants (the sample has no positions, so the test places its plants): loads when near, holds every plant, and a dot opens its plant with the keyboard and with the mouse
const map = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "es-CL" });
map.on("pageerror", (e) => problems.push(String(e)));
const outside = [];
map.on("request", (r) => { if (!r.url().startsWith(url)) outside.push(r.url()); });
const everyone = await (await fetch(`${url}data/plants.json`)).json();
await map.route("**/positions.json", async (route) => {
  const zones = await (await route.fetch()).json(), known = new Set(Object.values(zones).flatMap((z) => Object.keys(z.plants)));
  everyone.filter((p) => !known.has(String(p.id))).forEach((p, i) => { zones.norte_grande.plants[p.id] = [-20 - i / 2, -69.5]; });
  await route.fulfill({ json: zones });
});
await map.goto(url);
await map.locator(".dots").scrollIntoViewIfNeeded();
await map.locator(".dots svg.plot").waitFor();
assert.equal(await map.locator(".dots .plant").count(), everyone.length);
await map.locator(".dots svg.plot").focus();
await map.keyboard.press("ArrowRight");
const first = await map.locator(".dots .tip strong").textContent();
await map.keyboard.press("Enter");
await map.locator(".plant-head .h2").waitFor();
assert.equal(await map.locator(".plant-head .h2").textContent(), first);
assert.match(await map.locator('#sky a[href*="google.com"]').getAttribute("href"), /^https:\/\/www\.google\.com\/maps\/.*center=-\d/);
// Search list: readable (it once took the white of the header) and with the searched word marked
await map.waitForSelector("main[data-ready]");
const word = first.split(" ").at(-1);
await map.locator("#plant-search").fill(word);
const paint = await map.locator("#plant-list li span").first().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.closest("ul")).backgroundColor]);
assert.notEqual(paint[0], paint[1]);
assert.equal((await map.locator("#plant-list mark").first().textContent()).toLowerCase(), word.toLowerCase());
await map.keyboard.press("Escape");
// Search on the map: closed on a plant, open without one; a region narrows the list, zoom and drag move the view, a dot and a name open their plant
await map.waitForSelector("main[data-ready]");
assert.equal(await map.locator("#finder").count(), 0);
await map.locator("#finder-open").click();
await map.locator(".finder-map .plant").first().waitFor();
await map.goto(`${url}planta`);
await map.waitForFunction(() => document.querySelector("main[data-ready]") && document.querySelector("#finder:not([hidden]) .finder-map .plant"));
assert.equal(await map.locator(".finder-map .plant").count(), everyone.length);
const area = everyone.find((p) => p.name === first).region;
await map.locator("#finder-region").selectOption(area);
await map.waitForFunction((n) => document.querySelectorAll(".finder-map .plant").length < n || n < 10, everyone.length);
const shape = () => document.querySelector(".finder-map .land").getAttribute("d");      // the outline tells where the view is
const settled = async (act) => { const was = await map.evaluate(shape); await act(); await map.waitForFunction((w) => document.querySelector(".finder-map .land").getAttribute("d") !== w, was); };
await settled(() => map.getByRole("button", { name: "Alejar" }).click());
await settled(async () => {
  await map.locator(".finder-map").scrollIntoViewIfNeeded();
  const r = await map.locator(".finder-map").boundingBox();
  await map.mouse.move(r.x + 200, r.y + 300); await map.mouse.down(); await map.mouse.move(r.x + 160, r.y + 280, { steps: 4 }); await map.mouse.up();
});
assert.equal(new URL(map.url()).pathname, "/planta");      // a drag opens nothing
const top = map.locator(".finder-map .plant").last(), id = await top.getAttribute("data-id");
await top.click({ force: true });
await map.waitForFunction((x) => location.pathname === `/planta/${x}`, id);
await map.goto(`${url}planta`);
await map.waitForSelector("main[data-ready]");
const link = map.locator(".finder-side a").first(), to = await link.getAttribute("href");
await link.click();
await map.waitForFunction((x) => location.pathname === x, to);
assert.deepEqual(outside, []);      // nothing reaches Google before the reader asks

// Monthly files add up to findings.by_plant for every plant (kWh rounding only)
for (const [id, [reg, gap, zero]] of Object.entries(ref.by_plant)) {
  const months = Object.values((await (await fetch(`${url}data/p/${id}.json`)).json()).months);
  const sum = (f) => months.reduce((a, m) => a + f(m), 0) / 1e3;
  for (const [a, b] of [[sum((m) => m.registry), reg], [sum((m) => m.with.gap), gap], [sum((m) => m.without.gap), zero]])
    assert(Math.abs(a - b) < 0.011, `plant ${id}: ${a} vs ${b}`);
}
// Typing before the code arrives is not lost
const early = await browser.newPage();
let release;
const held = new Promise((r) => { release = r; });
await early.route("**/data/plants.json", async (route) => { await held; await route.continue(); });
await early.goto(`${url}planta`);
await early.locator("#plant-search").fill(word);
release();
await early.waitForSelector("main[data-ready]");
assert.equal(await early.locator("#plant-search").inputValue(), word);
await early.locator("#plant-list mark").first().waitFor();
// Without motion the pictures are complete and nothing keeps moving
const still = await browser.newPage({ reducedMotion: "reduce" });
await still.goto(url);
await still.waitForSelector("main[data-ready] h1");
await still.waitForLoadState("networkidle");
assert.equal(await still.evaluate(() => document.getAnimations().length), 0);
const evil = await browser.newPage();
await evil.route("**/plants.json", async (route) => {
  const body = await (await route.fetch()).json();
  for (const p of body) p.name = p.owner = "<img src=x onerror=window.hacked=1>";
  await route.fulfill({ json: body });
});
await evil.goto(`${url}planta/${ref.id}`);
await evil.waitForSelector("main[data-ready]");
await evil.locator(".plant-head .h2").waitFor();
assert.equal(await evil.evaluate(() => window.hacked), undefined);
assert.match(await evil.locator(".plant-head .h2").textContent(), /^<img/);

await browser.close();
await server.stop();
assert.deepEqual(problems, []);
console.log("ok");
process.exit(0);
