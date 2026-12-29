// Browser check of the built site: npm run build && npm test [screenshot folder]
// Phone and desktop, light and dark, both languages: no console errors, no page scroll sideways, first load under 500 KB,
// and the values on screen equal the parquet files. Needs playwright (local or global) and uv.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { preview } from "vite";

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

const server = await preview({ root: `${root}web`, preview: { port: 4173, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await playwright.chromium.launch();
const fmt = (v, k) => new Intl.NumberFormat("es-CL", { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: "always" }).format(v).replace("-", "−");
const problems = [];
const pages = { resumen: "", planta: "planta", dia: `planta/${ref.id}/${ref.date}`, emplazamiento: "emplazamiento", metodo: "metodo", investigacion: "investigacion" };

for (const [size, viewport] of Object.entries({ phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 900 } }))
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport, colorScheme, hasTouch: size === "phone", locale: "es-CL" });
    const page = await context.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`${size} console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${size} error: ${e}`));
    let bytes = 0;
    page.on("response", async (r) => { bytes += (await r.body().catch(() => "")).length; });
    for (const [name, hash] of Object.entries(pages)) {
      await page.goto(`${url}#/${hash}`);
      await page.waitForSelector("main:not([aria-busy]) h1");
      await page.waitForFunction(() => !document.querySelector("[aria-busy]"));
      await page.waitForLoadState("networkidle");
      if (name === "resumen" && size === "phone" && colorScheme === "light") {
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

// Hour table and tooltip, reached with the keyboard alone
await page.goto(`${url}#/planta/${ref.id}/${ref.date}`);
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
const before = await page.locator(".plant-head h2").textContent();
await page.locator("#plant-search").focus();
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForFunction((n) => document.querySelector(".plant-head h2")?.textContent !== n, before);
await page.goto(`${url}#/planta/${target}/${ref.date}`);
await page.waitForFunction((id) => location.hash.includes(id) && !document.querySelector("[aria-busy]"), target);
await page.getByLabel("Día anterior").click();
await page.waitForFunction((d) => document.querySelector("#day").value < d, ref.date);
await page.locator("#lang").click();
await page.getByRole("heading", { name: "Plant explorer" }).waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
await page.goto(`${url}#/planta/999999`);
await page.getByText("Plant not found").waitFor();
await page.goto(`${url}#/emplazamiento`);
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
await map.locator(".plant-head h2").waitFor();
assert.equal(await map.locator(".plant-head h2").textContent(), first);
assert.match(await map.locator('#sky a[href*="google.com"]').getAttribute("href"), /^https:\/\/www\.google\.com\/maps\/.*center=-\d/);
assert.deepEqual(outside, []);      // nothing reaches Google before the reader asks

// Monthly files add up to findings.by_plant for every plant (kWh rounding only)
for (const [id, [reg, gap, zero]] of Object.entries(ref.by_plant)) {
  const months = Object.values((await (await fetch(`${url}data/p/${id}.json`)).json()).months);
  const sum = (f) => months.reduce((a, m) => a + f(m), 0) / 1e3;
  for (const [a, b] of [[sum((m) => m.registry), reg], [sum((m) => m.with.gap), gap], [sum((m) => m.without.gap), zero]])
    assert(Math.abs(a - b) < 0.011, `plant ${id}: ${a} vs ${b}`);
}
// Without motion the pictures are complete and nothing keeps moving
const still = await browser.newPage({ reducedMotion: "reduce" });
await still.goto(url);
await still.waitForSelector("main:not([aria-busy]) h1");
await still.waitForLoadState("networkidle");
assert.equal(await still.evaluate(() => document.getAnimations().length), 0);
const evil = await browser.newPage();
await evil.route("**/plants.json", async (route) => {
  const body = await (await route.fetch()).json();
  for (const p of body) p.name = p.owner = "<img src=x onerror=window.hacked=1>";
  await route.fulfill({ json: body });
});
await evil.goto(`${url}#/planta/${ref.id}`);
await evil.locator(".plant-head h2").waitFor();
assert.equal(await evil.evaluate(() => window.hacked), undefined);
assert.match(await evil.locator(".plant-head h2").textContent(), /^<img/);

await browser.close();
await server.close();
assert.deepEqual(problems, []);
console.log("ok");
process.exit(0);
