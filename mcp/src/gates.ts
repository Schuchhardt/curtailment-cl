/** The four validation gates in words. They decide what the gap between available and injected energy may be called. */
import { hourlyMonths, readJson, type Row } from "./data.js";

const NAMES = ["gate1", "gate2", "gate3", "gate4"] as const;
const LIMITS = "RMSE 11, MAE 7, bias 4 % of capacity"; // Norma Tecnica art. 2-93, as in curtailment_cl/config.py

const verdict = (g: Row, yes: string, no: string) => (g.pass === true ? yes : no);
const interval = (x: Row) => `${x.gap_pct_capacity} % of capacity (90 % interval ${x.interval_90.join(" to ")}, ${x.plants} plants)`;

const READING: Record<(typeof NAMES)[number], (g: Row) => string> = {
  gate1: (g) =>
    `Does the model reproduce generation when there are no restrictions? Fleet error: RMSE ${g.fleet.rmse}, MAE ${g.fleet.mae}, ` +
    `bias ${g.fleet.bias} % of capacity over ${g.fleet.hours} hours; limits are ${LIMITS}. ` +
    verdict(g, "Within the limits, also in every month.", "Outside the limits for the fleet or for some month.") +
    ` Plant by plant, ${g.plants_passed} of ${g.plants_tested} are within them, so single-plant figures are weaker than fleet figures.`,
  gate2: (g) =>
    `Does a second method, which uses no irradiance, give similar results in clear hours? For the fleet they differ by MAE ${g.fleet.mae} and ` +
    `bias ${g.fleet.bias} % of capacity. ` +
    verdict(g, "They agree within the limits.", "They do not agree within the limits, so at least one of them is off in those hours."),
  gate3: (g) =>
    `Are the results consistent with the official registry, in the hours where it has an entry? Estimated gap ${g.physical_gwh} GWh against ` +
    `registry ${g.registry_gwh} GWh, ratio ${g.ratio}, tolerance ${g.tolerance}. ` +
    verdict(g, "It does: no sign of unit or clock errors.", "It does not, which may point to unit, clock or scale errors."),
  gate4: (g) =>
    `Is the difference related to the state of the power system, and not to the model? Extra gap at zero price: ${interval(g.curtailable)} in plants that receive ` +
    `curtailment orders, ${interval(g.placebo)} in small plants that do not (placebo). ` +
    `Variance explained beyond the other group: system variables ${g.r2_added_by_system}, model variables ${g.r2_added_by_model}. ` +
    verdict(g, "The effect is separated from model error.", "The effect is not separated from model error by this test."),
};

function describe(name: (typeof NAMES)[number], gates: Row) {
  try {
    return READING[name](gates[name]);
  } catch {
    return "Not available in gates.json; treated as not passed.";
  }
}

export function gateDetail() {
  const gates = readJson("gates.json");
  return NAMES.map((name) => ({ gate: name, pass: gates[name]?.pass === true, reading: describe(name, gates) }));
}

/** Attached to every result that carries an availability figure. */
export function gateStatus() {
  const gates = readJson("gates.json");
  const failed = NAMES.filter((n) => gates[n]?.pass !== true);
  const checked = { ...gates.gate1?.months, ...gates.gate3?.months };
  const unchecked = hourlyMonths().filter((m) => !(m in checked));
  const problems = [
    ...(failed.length ? [`Not all validation gates pass (failed: ${failed.join(", ")}).`] : []),
    ...(unchecked.length ? [`The gates do not cover every month of the hourly data (missing: ${unchecked.join(", ")}).`] : []),
  ];
  return {
    gates: Object.fromEntries(NAMES.map((n) => [n, !failed.includes(n)])),
    all_gates_pass: problems.length === 0,
    caveat:
      (problems.length
        ? `${problems.join(" ")} Report available minus injected as an unexplained gap, never as curtailment. `
        : "All four validation gates pass: available minus injected may be reported as estimated curtailment, always with its band. ") +
      "Available energy is a model estimate with a 5-95 % band. A difference from the registry is a measurement gap and says nothing about intent.",
  };
}

export const passedPlants = (): number[] => readJson("gates.json").gate1?.passed_plant_ids ?? [];
