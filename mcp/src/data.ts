/** Access to the published files: Parquet through DuckDB, JSON straight from disk. Files are read on every call, so a
 * regenerated dataset is picked up without restarting the server. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DuckDBInstance, type DuckDBValue } from "@duckdb/node-api";

export const DATA = resolve(process.env.CURTAILMENT_DATA || fileURLToPath(new URL("../../data", import.meta.url)));
const HOURLY = join(DATA, "hourly", "*.parquet");
const PLANTS = join(DATA, "plants.parquet");

export type Row = Record<string, any>;

const db = await DuckDBInstance.create(":memory:", { threads: "2" });

/** Runs one query. `hourly` and `plants` are available as tables; every value goes in as a bound parameter. */
export async function query(sql: string, values: Record<string, DuckDBValue> = {}): Promise<Row[]> {
  if (!existsSync(PLANTS)) throw new Error(`No dataset in ${DATA}. Set CURTAILMENT_DATA to the folder with plants.parquet.`);
  const files: Record<string, DuckDBValue> = {};
  const tables: string[] = [];
  if (/\bhourly\b/.test(sql)) {
    files.hourly_files = HOURLY;
    tables.push("hourly AS (SELECT * FROM read_parquet($hourly_files))");
  }
  if (/\bplants\b/.test(sql)) {
    files.plants_file = PLANTS;
    tables.push("plants AS (SELECT * FROM read_parquet($plants_file))");
  }
  const connection = await db.connect();
  try {
    const result = await connection.runAndReadAll(`WITH ${tables.join(", ")} ${sql}`, { ...values, ...files });
    return result.getRowObjectsJS() as Row[];
  } finally {
    connection.closeSync();
  }
}

export function readJson(name: string): Row {
  return JSON.parse(readFileSync(join(DATA, name), "utf8"));
}

/** Months with hourly data, YYYY-MM, from the file names. */
export const hourlyMonths = () =>
  readdirSync(join(DATA, "hourly")).filter((f) => f.endsWith(".parquet")).map((f) => f.slice(0, 7)).sort();

/** Compact form for lists: column names once, then one array per row. */
export function table(rows: Row[]) {
  const columns = Object.keys(rows[0] ?? {});
  return { columns, rows: rows.map((r) => columns.map((c) => r[c])) };
}

/** Compares names regardless of case, accents, dots and padding: "Cardones220" matches "CARDONES______220". */
export const plain = (s: string) => s.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
