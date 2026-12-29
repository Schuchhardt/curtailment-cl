#!/usr/bin/env node
/** MCP server over the curtailment-cl dataset. Read-only, stdio. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { DATA, plain, query, readJson, table, type Row } from "./data.js";
import { gateDetail, gateStatus, passedPlants } from "./gates.js";

const MAX_PLANTS = 200;
const MAX_HOURS = 744;
const MAX_BUSBARS = 100;

const BAND_NOTE =
  "low/high add up the hourly 5-95 % bounds, as if all hourly errors went the same way; for sums this is wider than a true 90 % band.";
const CLASSES_NOTE =
  "gap = available - injected. registry hours: the official registry reports a reduction. zero_price hours: busbar price at or below " +
  "1 USD/MWh and no registry entry. Hours with an outage or partial outage are in the totals but in neither gap.";

const server = new McpServer(
  { name: "curtailment-cl", version: "0.1.0" },
  {
    instructions:
      "Independent hourly estimate of available solar energy for plants all over Chile, next to the official " +
      "reduction registry of the Coordinador Electrico Nacional. Start with list_plants to get plant ids. Always report available " +
      "energy with its low-high band and the gate status; unless all_gates_pass is true, call available minus injected an " +
      "unexplained gap, not curtailment. Fields named physical_* hold that estimated gap. Dates are local (America/Santiago); hours are 1-24, hour-ending. Energy in MWh, prices in USD/MWh.",
  },
);

type Shape = Record<string, z.ZodType>;

function tool<S extends Shape>(name: string, title: string, description: string, inputSchema: S, run: (a: any) => Promise<Row> | Row) {
  const handler = async (args: unknown) => {
    try {
      return { content: [{ type: "text" as const, text: JSON.stringify(await run(args)) }] };
    } catch (e) {
      return { content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }], isError: true };
    }
  };
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  server.registerTool(name, { title, description, inputSchema: z.strictObject(inputSchema), annotations }, handler as any);
}

const plantId = z.number().int().min(0).max(2 ** 31 - 1).describe("Plant id from list_plants");
const period = {
  date_from: z.iso.date().optional().describe("First local day, YYYY-MM-DD. Default: start of the dataset"),
  date_to: z.iso.date().optional().describe("Last local day, inclusive, YYYY-MM-DD. Default: end of the dataset"),
};

const IN_PERIOD = "date BETWEEN coalesce($from::VARCHAR, '0000') AND coalesce($to::VARCHAR, '9999')";
function bounds(a: { date_from?: string; date_to?: string }) {
  if (a.date_from && a.date_to && a.date_from > a.date_to) throw new Error("date_from is after date_to.");
  return { from: a.date_from ?? null, to: a.date_to ?? null };
}

async function coverage() {
  const [c] = await query("SELECT min(date) AS first, max(date) AS last FROM hourly");
  return `The dataset covers ${c.first} to ${c.last}.`;
}

async function getPlant(id: number) {
  const [p] = await query(
    `SELECT plant_id::INTEGER AS plant_id, name, region, commune, owner, busbar, round(net_capacity_mw, 1) AS net_capacity_mw,
       round(observed_capacity_mw, 1) AS observed_capacity_mw, mount, storage_coupled, capacity_understated, in_registry,
       unrestricted_hours::INTEGER AS unrestricted_hours, round(rmse, 2) AS rmse, round(mae, 2) AS mae, round(bias, 2) AS bias
     FROM plants WHERE plant_id = $id`,
    { id },
  );
  if (!p) throw new Error(`No plant with id ${id}. Use list_plants to find it.`);
  return p;
}

/** Sums used by every aggregate. Rows without an estimate are left out of any comparison with it. */
const total = (column: string, where = "true") => `round(sum(${column}::DOUBLE) FILTER (WHERE ${where}), 1)`;
const gap = (column: string, status: string) =>
  `round(sum(${column}::DOUBLE - injected_mwh::DOUBLE) FILTER (WHERE status = '${status}'), 1)`;
const SUMMARY = `
  count(*)::INTEGER AS hours, count(*) FILTER (WHERE available_mwh IS NULL)::INTEGER AS hours_without_estimate,
  ${total("injected_mwh")} AS injected_mwh, ${total("available_mwh")} AS available_mwh,
  ${total("available_low_mwh")} AS available_low_mwh, ${total("available_high_mwh")} AS available_high_mwh,
  ${total("registry_mwh")} AS registry_mwh,
  ${total("registry_mwh", "status = 'registry' AND available_mwh IS NOT NULL")} AS registry_mwh_in_registry_hours,
  ${gap("available_mwh", "registry")} AS gap_in_registry_hours_mwh,
  ${gap("available_low_mwh", "registry")} AS gap_in_registry_hours_low_mwh,
  ${gap("available_high_mwh", "registry")} AS gap_in_registry_hours_high_mwh,
  ${gap("available_mwh", "zero_price")} AS gap_in_zero_price_hours_mwh,
  ${gap("available_low_mwh", "zero_price")} AS gap_in_zero_price_hours_low_mwh,
  ${gap("available_high_mwh", "zero_price")} AS gap_in_zero_price_hours_high_mwh`;

const plantCaveats = (p: Row) => [
  ...(p.in_registry ? [] : ["The plant is not in the official registry: registry_mwh is null, which does not mean zero."]),
  ...(p.storage_coupled ? ["The plant shares its connection with storage: injected energy can be shifted in time, so hourly gaps are not reliable."] : []),
  ...(p.capacity_understated ? ["Limited so often that it never showed its full capacity in the period: the estimate is a lower bound."] : []),
];

tool(
  "list_plants",
  "List plants",
  "Find solar plants and their ids. Returns capacity, busbar, whether the plant is in the official registry and with how much energy, whether it is coupled to " +
    "storage, and the error of its estimate in unrestricted hours (% of capacity). Filters combine; text ignores case and accents.",
  {
    region: z.string().max(100).optional().describe("Region, or part of its name, e.g. Atacama"),
    name: z.string().max(100).optional().describe("Part of the plant name"),
    storage_coupled: z.boolean().optional().describe("Only plants with (true) or without (false) coupled storage"),
    order_by: z.enum(["capacity", "registry"]).default("capacity").describe("registry: official registry energy over the whole period"),
    limit: z.number().int().min(1).max(MAX_PLANTS).default(50),
  },
  async (a) => {
    const rows = await query(
      `SELECT plant_id::INTEGER AS plant_id, name, region, commune, busbar, round(observed_capacity_mw, 1) AS observed_capacity_mw,
         mount, storage_coupled, capacity_understated, in_registry, round(r.registry_mwh, 1) AS registry_mwh, unrestricted_hours::INTEGER AS unrestricted_hours, round(mae, 2) AS mae, round(bias, 2) AS bias
       FROM plants LEFT JOIN (SELECT plant_id, sum(registry_mwh::DOUBLE) AS registry_mwh FROM hourly GROUP BY 1) r USING (plant_id)
       WHERE contains(strip_accents(lower(region)), strip_accents(lower(coalesce($region::VARCHAR, ''))))
         AND contains(strip_accents(lower(name)), strip_accents(lower(coalesce($name::VARCHAR, ''))))
         AND ($storage::BOOLEAN IS NULL OR storage_coupled = $storage::BOOLEAN)
       ORDER BY CASE WHEN $order = 'registry' THEN r.registry_mwh ELSE plants.observed_capacity_mw END DESC NULLS LAST, plant_id`,
      { region: a.region ?? null, name: a.name ?? null, storage: a.storage_coupled ?? null, order: a.order_by },
    );
    const passed = new Set(passedPlants());
    const shown = rows.slice(0, a.limit).map((r) => ({ ...r, passes_gate1_alone: passed.has(r.plant_id) }));
    return { total_matches: rows.length, returned: shown.length, row_cap: a.limit, order: `${a.order_by}, largest first`, ...table(shown), ...gateStatus() };
  },
);

tool(
  "plant_summary",
  "Plant summary",
  "Energy balance of one plant over a period, in total and by month: injected, estimated available with its band, official registry, and " +
    "the estimated gap (available - injected) in hours with a registry entry and in zero-price hours without one. Includes the plant's error score.",
  { plant_id: plantId, ...period },
  async (a) => {
    const plant = await getPlant(a.plant_id);
    const values = { id: a.plant_id, ...bounds(a) };
    const from = `FROM hourly WHERE plant_id = $id AND ${IN_PERIOD}`;
    const [{ first, last, ...totals }] = await query(`SELECT min(date) AS first, max(date) AS last, ${SUMMARY} ${from}`, values);
    if (!totals.hours) throw new Error(`No data for this plant in that period. ${await coverage()}`);
    const months = await query(`SELECT date[1:7] AS month, ${SUMMARY} ${from} GROUP BY 1 ORDER BY 1`, values);
    const status = await query(`SELECT status, count(*)::INTEGER AS hours ${from} GROUP BY 1 ORDER BY 1`, values);
    const { unrestricted_hours, rmse, mae, bias, ...info } = plant;
    return {
      plant: info,
      score: {
        unit: "% of observed capacity, unrestricted hours, whole dataset",
        unrestricted_hours, rmse, mae, bias,
        passes_gate1_alone: passedPlants().includes(a.plant_id),
      },
      period: { from: first, to: last },
      totals,
      hours_by_status: Object.fromEntries(status.map((s) => [s.status, s.hours])),
      by_month: table(months),
      notes: [CLASSES_NOTE, BAND_NOTE, ...plantCaveats(plant)],
      ...gateStatus(),
    };
  },
);

tool(
  "hourly",
  "Hourly series",
  "Hourly rows of one plant: status, injected, available with band, second estimator, registry, day-ahead forecast, busbar price, dispatch " +
    `order in force and irradiance. At most ${MAX_HOURS} rows per call; if truncated, the result says where to continue. For totals use plant_summary.`,
  {
    plant_id: plantId,
    date_from: z.iso.date().describe("First local day, YYYY-MM-DD"),
    date_to: z.iso.date().optional().describe("Last local day, inclusive. Default: date_from"),
    include_night: z.boolean().default(false),
    limit: z.number().int().min(24).max(MAX_HOURS).default(168).describe("Most rows to return"),
  },
  async (a) => {
    const plant = await getPlant(a.plant_id);
    const values = { id: a.plant_id, ...bounds({ ...a, date_to: a.date_to ?? a.date_from }), night: a.include_night };
    const from = `FROM hourly WHERE plant_id = $id AND ${IN_PERIOD} AND ($night OR status <> 'night')`;
    const number = (c: string, digits = 2) => `round(${c}::DOUBLE, ${digits}) AS ${c}`;
    const [{ n }] = await query(`SELECT count(*)::INTEGER AS n ${from}`, values);
    if (!n) throw new Error(`No rows for this plant in that period. ${await coverage()}`);
    const rows = await query(
      `SELECT date, hour::INTEGER AS hour, strftime(time_utc, '%Y-%m-%dT%H:%MZ') AS end_utc, status,
         ${["injected_mwh", "available_mwh", "available_low_mwh", "available_high_mwh", "envelope_mwh", "model_envelope_mwh", "registry_mwh", "forecast_mwh", "price_usd_mwh", "ordered_mw", "stated_available_mw", "limited_share"].map((c) => number(c)).join(", ")},
         ${number("ghi", 0)}, order_zone::VARCHAR AS order_zone
       ${from} ORDER BY time_utc LIMIT $limit`,
      { ...values, limit: a.limit },
    );
    const last = rows[rows.length - 1];
    return {
      plant: { plant_id: plant.plant_id, name: plant.name, busbar: plant.busbar, observed_capacity_mw: plant.observed_capacity_mw },
      total_rows: n, returned: rows.length, row_cap: a.limit,
      ...(n > rows.length ? { truncated: `Stops at ${last.date} hour ${last.hour}. Continue with date_from ${last.date}.` } : {}),
      ...table(rows),
      notes: [
        "envelope_mwh is a second, empirical estimate that uses no irradiance, for comparison. forecast_mwh is null where no day-ahead programme was available.",
        "ordered_mw and stated_available_mw come from the operator's dispatch instructions (null: no order in the last two hours). limited_share is the part of the hour with an order below the stated available power. order_zone is the reason the operator states with the order. The estimate uses none of them.",
        ...plantCaveats(plant),
      ],
      ...gateStatus(),
    };
  },
);

tool(
  "compare_registry",
  "Compare with the registry",
  "Official registry against the estimated gap (available - injected), restricted to hours with a registry entry, by month or by hour of " +
    "day, for the fleet or one plant. Includes injected/available in unrestricted hours as a control: it shows the model's own error.",
  { by: z.enum(["month", "hour_of_day"]).default("month"), plant_id: plantId.optional().describe("Leave out for the fleet"), ...period },
  async (a) => {
    const plant = a.plant_id === undefined ? null : await getPlant(a.plant_id);
    if (plant && !plant.in_registry) throw new Error(`${plant.name} is not in the official registry, so there is nothing to compare.`);
    const key = a.by === "month" ? "date[1:7]" : "hour::INTEGER";
    const reg = "status = 'registry'", free = "status = 'unrestricted'";
    const ratio = (over: string, under: string) => `round((${over}) / nullif(${under}, 0), 3)`;
    const sum = (c: string, where: string) => `sum(${c}::DOUBLE) FILTER (WHERE ${where})`;
    const columns = `
      count(*) FILTER (WHERE ${reg})::INTEGER AS registry_hours,
      ${total("injected_mwh", reg)} AS injected_mwh, ${total("available_mwh", reg)} AS available_mwh,
      ${total("registry_mwh", reg)} AS registry_mwh, ${gap("available_mwh", "registry")} AS physical_gap_mwh,
      ${gap("available_low_mwh", "registry")} AS physical_gap_low_mwh, ${gap("available_high_mwh", "registry")} AS physical_gap_high_mwh,
      ${ratio(sum("available_mwh - injected_mwh", reg), sum("registry_mwh", reg))} AS gap_over_registry,
      ${ratio(sum("injected_mwh + registry_mwh", reg), sum("available_mwh", reg))} AS official_over_available,
      ${ratio(sum("injected_mwh", free), sum("available_mwh", free))} AS control_injected_over_available,
      count(*) FILTER (WHERE ${free})::INTEGER AS control_hours`;
    const from = `
      FROM hourly JOIN plants USING (plant_id)
      WHERE in_registry AND available_mwh IS NOT NULL AND ${IN_PERIOD} AND (plant_id = $id OR ($id IS NULL AND comparable))`;
    const values = { id: a.plant_id ?? null, ...bounds(a) };
    const [{ first, last, plant_count, ...totals }] = await query(
      `SELECT min(date) AS first, max(date) AS last, count(DISTINCT plant_id)::INTEGER AS plant_count, ${columns} ${from}`, values);
    if (!first) throw new Error(`No data in that period. ${await coverage()}`);
    const rows = await query(`SELECT ${key} AS ${a.by}, ${columns} ${from} GROUP BY 1 HAVING count(*) FILTER (WHERE ${reg}) > 0 ORDER BY 1`, values);
    return {
      scope: plant ? { plant_id: plant.plant_id, name: plant.name } : { fleet: "comparable plants in the registry: no coupled storage, capacity not understated", plants: plant_count },
      period: { from: first, to: last },
      totals,
      by: a.by,
      ...table(rows),
      notes: [
        "official_over_available = (injected + registry) / available. Compare it with control_injected_over_available before reading a difference as a registry effect; the control covers the same plants in unrestricted hours.",
        "Groups with few registry_hours or control_hours are noisy.",
        BAND_NOTE,
        ...(plant ? plantCaveats(plant) : []),
      ],
      ...gateStatus(),
    };
  },
);

tool(
  "gate_status",
  "Validation gates",
  "The four validation gates with their result and a plain reading of each. They decide whether the gap may be called curtailment.",
  { include_raw: z.boolean().default(false).describe("Also return the figures of gates.json, by month where they exist") },
  (a) => {
    const [status, detail] = [gateStatus(), gateDetail()];
    if (!a.include_raw) return { ...status, detail };
    const { gate1, ...rest } = readJson("gates.json");
    const { passed_plant_ids, ...raw1 } = gate1 ?? {};
    return { ...status, detail, raw: { gate1: raw1, ...rest } };
  },
);

/* Siting: prices only, no availability estimate, hence no gate status. */

const SITING_NOTE =
  "Real marginal cost at the busbar, hourly mean, not a tariff: no transmission, capacity or contract charges. The load is assumed too " +
  "small to move the price and to know each day's cheapest hours. The past does not forecast new lines, storage or demand.";

const sitingPeriod = (m: Row) => {
  const months = Object.keys(m.free_by_month).sort();
  return { from: months[0], to: months[months.length - 1], days: m.days };
};

tool(
  "siting_rank",
  "Rank busbars",
  "Rank busbars for a flexible load, by how many hours a year the price is near zero (free_hours) or by the mean energy price paid when " +
    "running only the cheapest N hours of each day (cost).",
  {
    order_by: z.enum(["free_hours", "cost"]).default("free_hours"),
    hours_per_day: z.number().int().min(1).max(24).default(8).describe("Hours the load runs each day; sets the cost column"),
    limit: z.number().int().min(1).max(MAX_BUSBARS).default(15),
  },
  (a) => {
    const profiles = Object.entries(readJson("siting.json"));
    const all = profiles.map(([busbar, m]) => ({
      busbar,
      free_hours_per_year: m.hours_per_year_below["1"] as number,
      cost_usd_mwh: m.cost_running_cheapest_hours[a.hours_per_day] as number,
      mean_price_usd_mwh: m.mean_price,
      days_with_4_free_hours: m.days_with_4_free_hours,
      ...sitingPeriod(m),
    }));
    all.sort((x, y) => (a.order_by === "cost" ? x.cost_usd_mwh - y.cost_usd_mwh : y.free_hours_per_year - x.free_hours_per_year)
      || x.busbar.localeCompare(y.busbar));
    const shown = all.slice(0, a.limit).map((r, i) => ({ rank: i + 1, ...r }));
    return {
      order_by: a.order_by, hours_per_day: a.hours_per_day,
      total_busbars: all.length, returned: shown.length, row_cap: a.limit,
      ...table(shown),
      notes: [
        "Free means at or below 1 USD/MWh. days_with_4_free_hours is a share of days (0-1).",
        SITING_NOTE,
      ],
    };
  },
);

tool(
  "siting_busbar",
  "Busbar profile",
  "Full price profile of one busbar: hours a year below each price, share of free hours by hour of day and by month, mean price by hour, " +
    "typical length of free stretches, and cost for loads running different hours a day. Also lists the dataset's plants at that busbar.",
  { busbar: z.string().min(2).max(60).describe("Busbar code from siting_rank or name from list_plants, e.g. Cardones220; part of a name works if unique") },
  async (a) => {
    const profiles = readJson("siting.json");
    const plants = await query("SELECT plant_id::INTEGER AS plant_id, name, busbar, busbar_code FROM plants ORDER BY plant_id");
    const alias = plants.find((p) => plain(String(p.busbar)) === plain(a.busbar));   // the day-ahead programme spells busbars its own way
    const wanted = plain(String(alias?.busbar_code ?? a.busbar));
    const names = Object.keys(profiles);
    const exact = names.filter((n) => plain(n) === wanted);
    const found = exact.length ? exact : names.filter((n) => wanted && plain(n).includes(wanted));
    if (found.length !== 1) {
      throw new Error(found.length ? `"${a.busbar}" matches several busbars: ${found.join(", ")}.` : `No busbar matches "${a.busbar}". Known: ${names.join(", ")}.`);
    }
    const [name] = found;
    const { days, ...profile } = profiles[name];
    return {
      busbar: name,
      period: sitingPeriod(profiles[name]),
      ...profile,
      plants: plants.filter((p) => p.busbar_code === name).map((p) => ({ plant_id: p.plant_id, name: p.name })),
      notes: [
        "Prices in USD/MWh. Lists by hour go from hour 1 to 24 (local, hour-ending). free_by_* are shares of hours (0-1) at or below 1 USD/MWh.",
        "cost_running_cheapest_hours assumes perfect foresight; cost_8h_using_yesterday runs in the 8 hours that were cheapest the day before.",
        SITING_NOTE,
      ],
    };
  },
);

await server.connect(new StdioServerTransport());
console.error(`curtailment-cl MCP server ready, data in ${DATA}`);
