/** Starts the server over stdio, calls every tool and checks figures against separate DuckDB queries and the JSON files.
 * No figure is written here: the dataset is regenerated, so expected values are computed from the files. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { DuckDBInstance } from "@duckdb/node-api";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DATA = resolve(process.env.CURTAILMENT_DATA || join(ROOT, "..", "data"));
const json = (name) => JSON.parse(readFileSync(join(DATA, name), "utf8"));
const gates = json("gates.json");
const siting = json("siting.json");
const months = readdirSync(join(DATA, "hourly")).map((f) => f.slice(0, 7));

const client = new Client({ name: "test", version: "0" });
let db, plant, month;

const sql = async (text) => (await db.runAndReadAll(text)).getRowObjectsJS();
const H = `'${DATA}/hourly/*.parquet'`;
const P = `'${DATA}/plants.parquet'`;

async function call(name, args = {}) {
  const r = await client.callTool({ name, arguments: args });
  assert.ok(!r.isError, r.content[0].text);
  return JSON.parse(r.content[0].text);
}
async function refused(name, args, pattern) {
  const r = await client.callTool({ name, arguments: args });
  assert.ok(r.isError, `${name} should fail`);
  assert.match(r.content[0].text, pattern);
}
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);
const objects = (t) => t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])));
function hasGates(r) {
  const names = ["gate1", "gate2", "gate3", "gate4"];
  assert.deepEqual(r.gates, Object.fromEntries(names.map((n) => [n, gates[n].pass])));
  const covered = months.every((m) => m in gates.gate3.months || m in gates.gate1.months);
  assert.equal(r.all_gates_pass, covered && names.every((n) => gates[n].pass));
  assert.match(r.caveat, r.all_gates_pass ? /may be reported as estimated curtailment/ : /never as curtailment/);
}

before(async () => {
  db = await (await DuckDBInstance.create(":memory:")).connect();
  // The plant and month with most registry hours: every column has something to check.
  [plant] = await sql(`SELECT h.plant_id, p.name, p.region, left(h.date, 7) AS month, count(*) FROM ${H} h JOIN ${P} p ON p.plant_id = h.plant_id
    WHERE h.status = 'registry' AND NOT p.storage_coupled GROUP BY ALL ORDER BY 5 DESC, 1 LIMIT 1`);
  month = plant.month;
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [join(ROOT, "dist", "index.js")], env: { ...process.env, CURTAILMENT_DATA: DATA }, stderr: "ignore",
  }));
});
after(async () => { await client.close(); db?.closeSync(); });

test("lists seven read-only tools", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(),
    ["compare_registry", "gate_status", "hourly", "list_plants", "plant_summary", "siting_busbar", "siting_rank"]);
  for (const t of tools) assert.ok(t.annotations.readOnlyHint && t.description.length > 50, t.name);
});

test("list_plants filters, caps and treats text as text", async () => {
  const all = await call("list_plants", { limit: 5 });
  const [{ n }] = await sql(`SELECT count(*)::INT AS n FROM ${P}`);
  assert.equal(all.total_matches, n);
  assert.equal(all.rows.length, Math.min(5, n));
  hasGates(all);
  const some = await call("list_plants", { region: plant.region.toUpperCase(), name: plant.name.toLowerCase(), storage_coupled: false });
  assert.ok(objects(some).some((r) => r.plant_id === plant.plant_id));
  assert.equal((await call("list_plants", { name: "' OR 1=1 --" })).total_matches, 0);
  assert.equal((await call("list_plants", { name: "%" })).total_matches, 0);
});

test("plant_summary matches an independent query", async () => {
  const r = await call("plant_summary", { plant_id: plant.plant_id, date_from: `${month}-01`, date_to: `${month}-28` });
  const [e] = await sql(`SELECT sum(CAST(injected_mwh AS DECIMAL(12,3)))::DOUBLE AS inj, sum(CAST(available_mwh AS DECIMAL(12,3)))::DOUBLE AS av,
      sum(CASE WHEN status = 'registry' THEN CAST(available_mwh AS DECIMAL(12,3)) - CAST(injected_mwh AS DECIMAL(12,3)) END)::DOUBLE AS gap,
      sum(CAST(registry_mwh AS DECIMAL(12,3)))::DOUBLE AS reg
    FROM '${DATA}/hourly/${month}.parquet' WHERE plant_id = ${plant.plant_id} AND right(date, 2)::INT <= 28`);
  near(r.totals.injected_mwh, e.inj, 0.1);
  near(r.totals.available_mwh, e.av, 0.1);
  near(r.totals.registry_mwh, e.reg, 0.1);
  near(r.totals.gap_in_registry_hours_mwh, e.gap, 0.1);
  assert.ok(r.totals.available_low_mwh <= r.totals.available_high_mwh);
  assert.equal(r.by_month.rows.length, 1);
  assert.equal(r.score.passes_gate1_alone, gates.gate1.passed_plant_ids.includes(plant.plant_id));
  hasGates(r);
  await refused("plant_summary", { plant_id: 999999999 }, /list_plants/);
  await refused("plant_summary", { plant_id: plant.plant_id, date_from: "1999-01-01", date_to: "1999-02-01" }, /covers/);
});

test("hourly returns the stored rows and states truncation", async () => {
  const args = { plant_id: plant.plant_id, date_from: `${month}-01`, date_to: `${month}-28`, include_night: true };
  const r = await call("hourly", { ...args, limit: 30 });
  assert.equal(r.returned, 30);
  assert.ok(r.total_rows > 30 && r.truncated.includes("date_from"));
  hasGates(r);
  const expected = await sql(`SELECT date, hour::INT AS hour, injected_mwh, available_mwh FROM '${DATA}/hourly/${month}.parquet'
    WHERE plant_id = ${plant.plant_id} ORDER BY date, hour LIMIT 30`);
  objects(r).forEach((x, i) => {
    assert.deepEqual([x.date, x.hour], [expected[i].date, expected[i].hour]);
    near(x.injected_mwh, expected[i].injected_mwh, 0.006);
    near(x.available_mwh, expected[i].available_mwh, 0.006);
  });
  assert.ok(objects(await call("hourly", { plant_id: plant.plant_id, date_from: `${month}-02` })).every((x) => x.status !== "night"));
  await refused("hourly", { ...args, limit: 100000 }, /744/);
  await refused("hourly", { ...args, date_from: "2026-02-31" }, /date/i);
});

test("compare_registry reproduces gate 3 for the fleet", async () => {
  const r = await call("compare_registry");
  hasGates(r);
  assert.deepEqual(objects(r).map((x) => x.month), Object.keys(gates.gate3.months).sort(), "gates.json and hourly/ come from different builds");
  near(r.totals.registry_mwh / 1e3, gates.gate3.registry_gwh, 0.06);
  near(r.totals.physical_gap_mwh / 1e3, gates.gate3.physical_gwh, 0.06);
  near(r.totals.gap_over_registry, gates.gate3.ratio, 0.0011);
  const one = await call("compare_registry", { plant_id: plant.plant_id, by: "hour_of_day", date_from: `${month}-01`, date_to: `${month}-31` });
  const [e] = await sql(`SELECT count(*)::INT AS n, sum(registry_mwh::DOUBLE) AS reg FROM ${H}
    WHERE plant_id = ${plant.plant_id} AND date LIKE '${month}%' AND status = 'registry' AND available_mwh IS NOT NULL`);
  assert.equal(objects(one).reduce((s, x) => s + x.registry_hours, 0), e.n);
  near(one.totals.registry_mwh, e.reg, 0.1);
  const [out] = await sql(`SELECT plant_id::INT AS id FROM ${P} WHERE NOT in_registry LIMIT 1`);
  if (out) await refused("compare_registry", { plant_id: out.id }, /not in the official registry/);
});

test("gate_status reads every gate", async () => {
  const r = await call("gate_status", { include_raw: true });
  hasGates(r);
  assert.equal(r.detail.length, 4);
  for (const g of r.detail) assert.ok(!/undefined|Not available/.test(g.reading), g.reading);
  assert.deepEqual(r.raw.gate3, gates.gate3);
});

test("siting_rank orders by free hours and by cost", async () => {
  const free = objects(await call("siting_rank", { limit: 100 }));
  const most = Math.max(...Object.values(siting).map((m) => m.hours_per_year_below["1"]));
  assert.equal(free[0].free_hours_per_year, most);
  const cost = objects(await call("siting_rank", { order_by: "cost", hours_per_day: 12 }));
  assert.equal(cost[0].cost_usd_mwh, Math.min(...Object.values(siting).map((m) => m.cost_running_cheapest_hours["12"])));
  const between = await call("siting_rank", { order_by: "cost", hours_per_day: 10, limit: 100 });
  for (const x of objects(between)) {
    assert.equal(x.cost_usd_mwh, siting[x.busbar].cost_running_cheapest_hours["10"]);
  }
});

test("siting_busbar returns the full profile", async () => {
  const name = Object.keys(siting)[0];
  const r = await call("siting_busbar", { busbar: name.replace(/[._]/g, "").toLowerCase() });
  assert.equal(r.busbar, name);
  assert.deepEqual(r.free_by_hour, siting[name].free_by_hour);
  assert.equal(r.period.days, siting[name].days);
  const andes = await call("siting_busbar", { busbar: "Andes220" });   // spelled ANDES_SNG in the price service
  assert.ok(andes.busbar.startsWith("ANDES_SNG") && andes.plants.length > 0);
  await refused("siting_busbar", { busbar: "no such place" }, /No busbar matches/);
});
