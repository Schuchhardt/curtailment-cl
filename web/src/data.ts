/** Types and cached loading of the files written by curtailment_cl/export.py. Energy in MWh. */
import { gwh, t } from "./dom";

export interface Band { gap: number; low: number; high: number }
export interface Score { hours: number; rmse: number; mae: number; bias: number }
export interface Contrast { gap_pct_capacity: number; interval_90: [number, number]; plants: number }
/** Errors in % of capacity. Only `hours` when there are fewer than 50. */
export interface Errors { hours: number; reference_mae?: number; reference_bias?: number; physical_mae?: number; physical_bias?: number }
/** Gate 3 plant by plant: of the plants with more than `over` GWh in the registry, how many are inside its limit on their own. */
export interface Spread { over: number; plants: number; inside: number }
export interface Overview {
  period: [string, string]; months: string[]; plants: number; injected: number; registry: number;
  orders: null | { days_with_orders: number; plants_with_orders: number;
    zero_price_without_registry: { gap_gwh: number; gap_under_limiting_order_gwh: number; share_of_gap_under_limiting_order: number;
      share_interval_90: [number, number]; share_of_hours_under_limiting_order: number; injected_within_10pct_of_capacity_of_order: number;
      ordered_gwh: number; injected_gwh: number; stated_available_gwh: number; physical_gwh: number;
      hours_with_day_ahead_sample: number; share_where_day_ahead_was_not_above_output: number | null };
    registry_hours_under_limiting_order: { hours: number; physical_over_stated_available: number } };
  /** Mean day of each month, MW by hour, comparable plants in the registry. `low` and `high` bound the gap of the day, MWh. */
  day: Record<string, { available: number[]; injected: number[]; low: number; high: number }>;
  congestion: null | Record<"zero_price" | "registry", {
    causes: Record<string, { plant_hours: number; gap_gwh: number; registry_gwh: number; south_price_mean: number | null; south_above_10_usd_share: number | null }>;
    line_share: number; line_share_interval_90: [number, number]; lines_gwh: Record<string, number>;
    months_gwh: Record<"system" | "line", Record<string, number>> }>;
  flows: null | { line: string; days: number; line_hours: number; line_days: number; full_hours: number; full_median_mw: number;
    one_circuit_out_hours: number; one_circuit_out_median_mw: number; system_hours: number; system_median_mw: number };
  reference: null | { days: string[]; plants: number;
    peak_check: { plant_months: number; output_above_reference_by_5pct: number };
    unrestricted: Errors & { midday: Errors } };
  same_hours: Band & { registry: number; plants: number; months: Record<string, Band & { registry: number }> };
  zero_price: Record<"curtailable" | "placebo", Band & { plants: number; hours: number; months: Record<string, Band> }>;
  zones: Record<string, { plants: number; capacity_mw: number; injected_gwh: number; registry_gwh_all: number; listed_plants: number;
    error: Score; months: number; months_outside: string[]; gate1: boolean; median_plant_mae: number; plants_passed: number;
    gap: Partial<Record<"curtailable" | "placebo", { plants: number; gap_gwh: number; interval_90_gwh: [number, number] }>>;
    registry_hours?: { registry_gwh: number; physical_gap_bias_corrected_gwh: number; interval_90_gwh: [number, number]; ratio: number; gate3: boolean } }>;
  storage_plants: number; understated_plants: number; excluded_hours: { outage?: number; reduced?: number };
  gates: {
    gate1: { fleet: Score; months: Record<string, Score>; plants_tested: number; plants_passed: number; median_plant_mae: number; pass: boolean };
    gate2: { plant_hours: Score; fleet: Score; against_central_estimate: Score; pass: boolean };
    gate3: { registry_gwh: number; physical_gwh: number; ratio: number; plants: number; months: Record<string, unknown>; months_outside_tolerance: number; pass: boolean; spread?: Spread | null };
    gate4: { curtailable: Contrast; placebo: Contrast; placebo_held_out: Contrast; placebo_by_zone: Record<string, Contrast>; r2_added_by_system: number; r2_added_by_model: number; pass: boolean };
  };
  limits: { rmse: number; mae: number; bias: number; gate3: number; fleet_share: number; price_free: number; price_zero: number;
            reduced_days: number; reduced_ratio: number };
}
/** Months before the main series, from curtailment_cl/history.py. `passes`: gate 1 for the fleet, then gates 2, 3 and 4. */
export interface History {
  plants: number; listed: number; registry: number; gap: Band; months: Record<string, Band & { registry: number }>;
  years: { from: string; to: string; mae: number; bias: number; registry_gwh: number; physical_gwh: number; ratio: number; joined: boolean; passes: boolean[]; months_outside: string[] }[];
}
export interface Plant {
  id: number; name: string; region: string; commune: string; lat: number; lon: number; owner: string; mw: number; peak: number; band: [number, number]; mount: string; busbar: string | null;
  hours: number; rmse: number; mae: number; bias: number; pass: boolean; storage: boolean; understated: boolean; in_registry: boolean; registry: number;
}
export interface PlantMonth {
  injected: number; registry: number; registry_hours: number; with: Band; zero_hours: number; without: Band; excluded_hours: number;
}
type Column = (number | null)[];
export interface Hourly { status: Column; inj: Column; av: Column; lo: Column; hi: Column; reg: Column; price: Column;
  /** Dispatch order in force and the available power it states, mean MW of the hour. */ ord: Column; say: Column;
  /** Reason stated with the order, an index of WHY. */ why: Column }
export interface Busbar {
  id: string; plants: number; days: number; from: string; to: string; whole_years: boolean; mean: number; free: number; cost: Record<string, number>;
  cost_8h_yesterday: number | null; stretch: number; days4: number; heat?: Record<string, Column>;
}

async function read(path: string): Promise<unknown> {
  if (import.meta.env.SSR) return JSON.parse(await (await import("node:fs/promises")).readFile(`public/${path}`, "utf8"));
  const r = await fetch(`/${path}`);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}
const cache = new Map<string, Promise<unknown>>();
function load<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = read(path) as Promise<T>;
    if (import.meta.env.SSR && path.startsWith("data/p/")) return p;      // 115 MB in all: not kept while the site is built
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}
export interface ZoneMap { outline: [lon: number, lat: number][]; plants: Record<string, [lat: number, lon: number]>;
  /** Moved away from the catalogue, and those whose figures still use the old place. */ corrected: number[]; pending: number[] }
/** Written by tools/plant_positions.py, apart from the export. */
export const positions = () => load<Record<string, ZoneMap>>("positions.json");
/** The total of gate 3 hides errors that cancel out. Counted from the files of each plant when the site is built; the browser reads the result. */
let counted: Promise<Spread | null> | undefined;
export const spread = (): Promise<Spread | null> => counted ??= import.meta.env.SSR ? count() : load<Spread>("spread.json").catch(() => null);
async function count(): Promise<Spread> {
  const over = 5, limit = (await load<Overview>("data/overview.json")).limits.gate3, ratios: number[] = [];
  for (const p of (await plants()).filter((x) => x.in_registry && !x.storage && !x.understated && x.registry > over * 1000)) {
    const months = Object.values((await plantFile(p.id)).months);
    ratios.push(months.reduce((s, m) => s + m.with.gap, 0) / months.reduce((s, m) => s + m.registry, 0));
  }
  return { over, plants: ratios.length, inside: ratios.filter((r) => Math.abs(r - 1) <= limit).length };
}
export const overview = async (): Promise<Overview> => {
  const [o, s] = await Promise.all([load<Overview>("data/overview.json"), spread()]);
  return { ...o, gates: { ...o.gates, gate3: { ...o.gates.gate3, spread: s } } };
};
/** Kept apart from the export, like the positions. The page works without it. */
export const historyData = () => load<History>("history.json").catch(() => null);
export const plants = () => load<Plant[]>("data/plants.json");
export const siting = () => load<Busbar[]>("data/siting.json");
type Stored = Pick<Hourly, "status" | "inj"> & Partial<Hourly>;   // a column without values is left out of the file
const plantFile = (id: number) => load<{ months: Record<string, PlantMonth>; hours: Record<string, Stored> }>(`data/p/${id}.json`);
const monthsOf = new Map<number, Promise<Record<string, PlantMonth>>>();
export function plantMonths(id: number) {
  let p = monthsOf.get(id);
  if (!p) {
    p = plantFile(id).then((x) => x.months);
    p.catch(() => monthsOf.delete(id));
    monthsOf.set(id, p);
  }
  return p;
}
/** One month of a plant, with the price of its busbar. The band is the estimate plus two constants, cut at 0 and at the peak. */
export async function hourly(p: Plant, month: string): Promise<Hourly | null> {
  const [file, prices] = await Promise.all([plantFile(p.id), p.busbar ? load<Record<string, Column>>(`data/b/${p.busbar}.json`) : {} as Record<string, Column>]);
  const x = file.hours[month];
  if (!x) return null;
  const none: Column = x.inj.map(() => null), av = x.av ?? none;
  const limit = (d: number) => av.map((v) => (v == null ? null : v > 0 ? Math.min(p.peak, Math.max(0, v + d)) : 0));
  const priced = prices[month] ?? none;
  return { reg: none, ord: none, say: none, why: none, ...x, av, lo: limit(p.band[0]), hi: limit(p.band[1]), price: x.inj.map((v, i) => (v == null ? null : priced[i])) };
}

export const WHY: [string, string][] = [
  ["Sobra energía en el sistema", "Surplus in the system"], ["Línea o subestación al límite", "Line or substation at its limit"],
  ["Seguridad", "Security"], ["Otro", "Other"],
];
/** Order of STATUS in curtailment_cl/dataset.py. */
export const STATUS: [string, string][] = [
  ["Noche", "Night"],
  ["Sin inyección en todo el día", "No output all day"],
  ["Disponibilidad parcial de la central", "Plant partly available"],
  ["Con registro de reducción", "Registry entry"],
  ["Sin restricción", "Unrestricted"],
  ["Precio bajo", "Low price"],
  ["Precio cero, sin registro", "Zero price, no registry entry"],
  ["Sin precio", "No price"],
  ["Sin irradiancia satelital", "No satellite irradiance"],
];

/** Wind loss at one range of gusts, % of capacity, with its 90 % band. */
export interface Gust { from_kmh: number; to_kmh: number | null; loss: number | null; band: [number, number] | null; hours: number; plants: number; days: number }
interface FitErrors { mae: number; bias: number; midday_bias: number }
export interface Candidate { plant: FitErrors; fleet: FitErrors; hours_moved?: { share: number; before: { mae: number; bias: number }; after: { mae: number; bias: number } };
  rule?: { error_falls: boolean; by_enough: boolean; bias_no_worse: boolean; kept: boolean } }
/** Written by tools/site/results.py: the study of docs/INVESTIGACION.md. */
export interface Research {
  wind: { development: Record<string, Gust[]>; norte_grande_development: Gust[]; confirmation: Record<string, Record<string, Gust[]>>; gap: { explained_gwh: number; band_gwh: [number, number]; share_of_hours_windy: number } };
  hills: { rows: { side: string; hidden: string; bias: number; mae: number; hours: number; plants: number }[]; gap: { explained_gwh: number; plants: number } };
  near: { rows: { side: string; shaded: string; bias: number; hours: number; plants: number }[] };
  candidates: Record<"base" | "H" | "O" | "HO" | "L", Candidate> & { plants: number; hours: number };
  gap: { gwh: number; band_gwh: [number, number] };
  surroundings: { plants: number; mapped: number; hills_over_1pct: number; near_over_1pct: number; median_hills: number; median_near: number; max_hills: number; max_near: number; hill_over_5deg: number };
  where: { sun_over_20: number; hidden_hours: number; hidden_error: number; corr_hills: number; corr_near: number; plants: number };
}
export const research = () => load<Research>("research.json");
/** The study has the gap of the day it was made. Says so when the published one is another. */
export async function studyNote(x: Research) {
  const now = (await overview()).zero_price.curtailable;
  return Math.round(now.gap / 1e3) !== Math.round(x.gap.gwh) && t(`El estudio usó la brecha de ese momento, con ${x.hills.gap.plants} centrales. Después sacamos una que comparte conexión con una batería, y hoy la brecha publicada es de ${gwh(now.gap)} GWh en ${now.plants}.`,
    `The study used the gap of that moment, with ${x.hills.gap.plants} plants. We later took out one that shares its connection with a battery, and the published gap is now ${gwh(now.gap)} GWh in ${now.plants}.`);
}
/** h: height of the hills in degrees, every 10 degrees from north to the east; hl, nl: share of a clear year hidden by hills, and by trees and buildings, %;
 *  t: share of the 200 m around with trees, %; o: 1 when the outline of the plant is mapped. */
export interface Around { h: number[]; hl: number; nl: number; t: number; o: 0 | 1 }
export const surroundings = () => load<Record<string, Around>>("surroundings.json");
