/** The study of wind, hills, trees and buildings, and what other research adds. Figures come from research.json; those of other studies are cited.
 *  Aerosols and water vapour are a later study with no data file: its figures are copied from docs/INVESTIGACION_AEROSOLES.md. */
import { chart, column, scale, table, ticks, yAxis } from "./chart";
import { deep } from "./depth";
import { h, num, pct, range, s, t, type Child } from "./dom";
import { research, studyNote, type Candidate, type Gust, type Research } from "./data";

const REPO = "https://github.com/Schuchhardt/vertimiento-cl/blob/main/docs";
const signed = (v: number, k = 1) => (v > 0 ? "+" : "") + num(v, k);
const yes = (ok: boolean) => h("span", { class: ok ? "ok" : "no" }, h("span", { "aria-hidden": "true" }, ok ? "✓ " : "✕ "), ok ? t("Sí", "Yes") : "No");
const doi = (id: string, label: string) => h("a", { href: `https://doi.org/${id}` }, label);

export async function researchView(): Promise<Child[]> {
  const x = await research(), S = x.surroundings, G = x.wind.gap, W = x.where, H = x.hills.rows, L = x.candidates.L, moved = L.hours_moved!, note = await studyNote(x);
  const full = H.filter((r) => r.hidden === "100"), free = H.filter((r) => r.hidden === "0"), found = x.wind.confirmation.norte_grande.tracker.at(-1)!;
  return [
    h("div", { class: "hero" }, h("h1", {}, t("¿Y si fue el viento, un cerro o un árbol?", "What if it was wind, a hill or a tree?")),
      h("p", { class: "lead" }, t("Una diferencia entre la estimación y la generación real puede tener causas externas que el modelo no considera. Investigamos el viento, los cerros, los árboles y las construcciones, y después los aerosoles y la humedad del aire. Con estos métodos, explicarían una parte muy pequeña de la brecha.", "A difference between the estimate and real generation can have outside causes that the model does not consider. We studied wind, hills, trees and buildings, and later aerosols and water vapour in the air. With these methods, they would explain a very small part of the gap."))),
    h("section", {}, h("h2", {}, t("Lo que encontramos", "What we found")),
      h("p", { class: "lead" }, t(`De los ${num(x.gap.gwh)} GWh de brecha en horas de precio cero sin reducción registrada, el viento explicaría unos ${num(G.explained_gwh)} (${range(num(G.band_gwh[0]), num(G.band_gwh[1]))}) y los cerros ${num(x.hills.gap.explained_gwh, 1)}. El período va de abril de 2025 a noviembre de 2026.`, `Of the ${num(x.gap.gwh)} GWh gap in zero-price hours with no recorded reduction, wind would explain about ${num(G.explained_gwh)} (${range(num(G.band_gwh[0]), num(G.band_gwh[1]))}) and hills ${num(x.hills.gap.explained_gwh, 1)}. The period runs from April 2025 to November 2026.`)),
      note && h("p", {}, note),
      h("p", {}, t("Son estimaciones, no causas demostradas. El dato de viento viene de celdas de unos 25 km, así que el efecto real puede ser mayor.", "These are estimates, not proven causes. The wind data come from cells of about 25 km, so the real effect may be larger.")),
      h("ul", { class: "points" },
        h("li", {}, h("strong", {}, t("Cerros. ", "Hills. ")), t(`Sí tapan el sol. Con el sol bajo y tapado por completo, la estimación queda ${num(full[0].bias, 1)} puntos de capacidad por sobre lo real en la mañana y ${num(full[1].bias, 1)} en la tarde; sin cerro son ${num(free[0].bias, 1)} y ${num(free[1].bias, 1)}.`,
          `They do hide the sun. With a low sun fully hidden, the estimate reads ${num(full[0].bias, 1)} points of capacity above real output in the morning and ${num(full[1].bias, 1)} in the afternoon; without a hill it is ${num(free[0].bias, 1)} and ${num(free[1].bias, 1)}.`)),
        h("li", {}, h("strong", {}, t("Árboles y construcciones. ", "Trees and buildings. ")), t(`Pesan poco. A la mitad de las centrales les quitan menos de ${num(Math.ceil(S.median_near * 10) / 10, 1)} % de la energía del año; a ${S.near_over_1pct} de ${S.plants} les quitan más de 1 %, con un máximo de ${num(S.max_near, 1)} %.`,
          `They weigh little. For half of the plants they take less than ${num(Math.ceil(S.median_near * 10) / 10, 1)} % of the year's energy; for ${S.near_over_1pct} of ${S.plants} they take more than 1 %, at most ${num(S.max_near, 1)} %.`)),
        h("li", {}, h("strong", {}, t("Viento. ", "Wind. ")), t(`En el Norte Grande las centrales con seguidor pierden ${num(found.loss, 1)} % de su capacidad (${range(num(found.band![0], 1), num(found.band![1], 1))}) con ráfagas sobre ${found.from_kmh} km/h. En el Centro y el Sur no vemos pérdida.`,
          `In the far north, plants with trackers lose ${num(found.loss, 1)} % of capacity (${range(num(found.band![0], 1), num(found.band![1], 1))}) at gusts above ${found.from_kmh} km/h. In the centre and the south we see no loss.`))),
      h("div", { class: "aside" }, h("h3", {}, t("La estimación publicada no cambió", "The published estimate did not change")),
        h("p", {}, t(`Probamos cuatro correcciones con reglas escritas antes de ver resultados. Ninguna las cumplió. La mejor baja el error de una central promedio de ${num(x.candidates.base.plant.mae, 2)} a ${num(L.plant.mae, 2)} %, menos que el mínimo de 0,05 que habíamos exigido.`,
          `We tried four corrections under rules written before seeing results. None met them. The best lowers the error of an average plant from ${num(x.candidates.base.plant.mae, 2)} to ${num(L.plant.mae, 2)} %, less than the 0.05 we had required.`)))),
    h("section", {}, h("h2", {}, t("Los cerros tapan el sol bajo", "Hills hide a low sun")),
      h("div", { class: "charts" }, hills(H)),
      deep(t("cómo se midió y qué pasa al corregirlo", "how it was measured and what a correction does"),
        h("p", {}, t(`Calculamos el horizonte de cada central hasta 40 km con el modelo de superficie Copernicus GLO-30. ${S.hill_over_5deg} de ${S.plants} tienen cerros de más de 5° al este o al oeste. Quitar la luz directa mientras el sol está tras el cerro cambia ${pct(moved.share, 1)} de las horas y en ellas baja el error de ${num(moved.before.mae, 1)} a ${num(moved.after.mae, 1)} % y el sesgo de ${num(moved.before.bias, 1)} a ${num(moved.after.bias, 1)} %.`,
          `We computed the horizon of every plant out to 40 km with the Copernicus GLO-30 surface model. ${S.hill_over_5deg} of ${S.plants} have hills above 5° to the east or west. Taking direct light out while the sun is behind the hill changes ${pct(moved.share, 1)} of the hours, and in them lowers the error from ${num(moved.before.mae, 1)} to ${num(moved.after.mae, 1)} % and the bias from ${num(moved.before.bias, 1)} to ${num(moved.after.bias, 1)} %.`)),
        candidates(x))),
    h("section", {}, h("h2", {}, t("El viento importa en el norte", "Wind matters in the north")),
      h("div", { class: "charts" }, wind(x)),
      deep(t("umbrales, prueba de confirmación y dudas", "thresholds, confirmation test and doubts"),
        h("p", {}, t("Con viento fuerte los seguidores se ponen horizontales para protegerse y captan menos sol. En un sitio de Atacama eso costó entre 2,18 y 2,48 % de la energía del año (", "In strong wind trackers go flat to protect themselves and catch less sun. At one site in Atacama that cost 2.18 to 2.48 % of the year's energy ("),
          doi("10.3390/app162412457", "Sánchez Soler et al., 2026"), t("). Comparamos cada hora con horas de la misma central, mes y hora del día con ráfagas bajo 29 km/h.", "). We compare each hour with hours of the same plant, month and hour of day with gusts under 29 km/h.")),
        h("p", {}, t("El efecto del norte no estaba previsto: apareció al separar por zona. Por eso lo volvimos a medir en centrales que no habíamos mirado, y se confirmó por poco. Las pocas centrales fijas de esa zona también bajan, así que no podemos asegurar que la causa sea el seguidor.",
          "The effect in the north was not predicted: it appeared when splitting by zone. So we measured it again on plants we had not looked at, and it was confirmed by a small margin. The few fixed plants of that zone also lose, so we cannot say for certain that the tracker is the cause.")),
        gusts(t("Centrales de confirmación, Norte Grande con seguidor", "Confirmation plants, far north with trackers"), x.wind.confirmation.norte_grande.tracker),
        gusts(t("Centrales de confirmación, Norte Grande fijas", "Confirmation plants, far north, fixed"), x.wind.confirmation.norte_grande.fixed),
        h("p", { class: "note" }, t("Las ráfagas son de ERA5, con celdas de unos 25 km: no ven el viento de cada valle, así que el efecto real puede ser mayor.", "Gusts are from ERA5, with cells of about 25 km: they miss the wind of each valley, so the real effect may be larger.")))),
    air(),
    h("section", {}, h("h2", {}, t("Dónde está el error que queda", "Where the remaining error is")),
      h("p", { class: "lead" }, t(`No está en el entorno: las centrales con más cerros o más árboles no son las que peor estimamos. ${pct(W.sun_over_20)} del error ocurre con el sol a más de 20° de altura.`,
        `Not in the surroundings: the plants with more hills or trees are not the ones we estimate worst. ${pct(W.sun_over_20)} of the error happens with the sun more than 20° high.`)),
      h("p", {}, t("Lo que sigue, en orden: suciedad de los paneles en la costa norte, fallas parciales que hoy no se detectan y una curva de nubes que distinga la costa del interior. Cada idea tendrá reglas escritas antes y se probará con meses que aún no se publican.",
        "Next, in order: soiling of the panels on the northern coast, partial faults that go undetected today, and a cloud curve that tells the coast from inland. Each idea will have rules written first and will be tested on months not yet published.")),
      h("p", {}, t("El estudio de aerosoles dejó otra pista: cómo se separa la luz directa de la difusa. Revisarla requiere mediciones en tierra y reglas propias, después de la prueba de diciembre de 2026.",
        "The study of aerosols left another lead: how direct light is separated from diffuse light. Checking it needs ground measurements and rules of its own, after the December 2026 test.")),
      deep(t("correlaciones y horas tapadas", "correlations and hidden hours"),
        h("p", {}, t(`En ${W.plants} centrales de desarrollo, la correlación de rangos entre el error y la energía que tapan los cerros es ${num(W.corr_hills, 2)}, y con la que tapan árboles y construcciones, ${num(W.corr_near, 2)}. Las horas con algo de sol tras un cerro son ${pct(W.hidden_hours)} del total y suman ${pct(W.hidden_error)} del error.`,
          `Over ${W.plants} development plants, the rank correlation between error and the energy hidden by hills is ${num(W.corr_hills, 2)}, and with that hidden by trees and buildings, ${num(W.corr_near, 2)}. Hours with some sun behind a hill are ${pct(W.hidden_hours)} of the total and add ${pct(W.hidden_error)} of the error.`)))),
    h("section", {}, h("h2", {}, t("Los estudios que revisamos", "The studies we reviewed")),
      h("p", {}, t("Qué aporta cada uno y qué hicimos con eso. Se indica cuando solo pudimos leer el resumen o la ficha.", "What each one adds and what we did with it. We say so when only the abstract or the record could be read.")), studies()),
    h("section", { class: "prose" }, h("h2", {}, t("Informe y datos", "Report and data")),
      h("p", {}, h("a", { href: `${REPO}/INVESTIGACION.md` }, t("Informe completo", "Full report (in Spanish)")), ". ", h("a", { href: `${REPO}/SITE_PROTOCOL.md` }, t("Reglas escritas antes de los resultados", "Rules written before the results")), t(" (en inglés).", ".")),
      h("p", {}, t("Aerosoles y humedad: ", "Aerosols and water vapour: "), h("a", { href: `${REPO}/INVESTIGACION_AEROSOLES.md` }, t("informe", "report (in Spanish)")), t(" y ", " and "), h("a", { href: `${REPO}/AEROSOL_PROTOCOL.md` }, t("reglas", "rules")), t(" (en inglés).", ".")),
      h("p", {}, t("Fuentes del entorno: relieve Copernicus GLO-30 (ESA); altura de árboles de Meta y WRI; construcciones de Overture Maps y contornos de centrales de OpenStreetMap (ODbL); ráfagas ERA5 (Copernicus) servidas por Open-Meteo.",
        "Sources for the surroundings: Copernicus GLO-30 relief (ESA); tree height from Meta and WRI; buildings from Overture Maps and plant outlines from OpenStreetMap (ODbL); ERA5 gusts (Copernicus) served by Open-Meteo."))),
  ];
}

/** Figures of docs/INVESTIGACION_AEROSOLES.md, 31 December 2026. */
function air() {
  const title = t("Error en centrales de desarrollo que no se usaron para aprender la corrección", "Error at development plants not used to learn the correction");
  return h("section", {}, h("h2", {}, t("Los aerosoles y la humedad explican poco", "Aerosols and water vapour explain little")),
    h("p", { class: "lead" }, t("Los aerosoles son partículas en el aire, como polvo o humo. Con cielo despejado, un día cargado de aerosoles o de humedad deja la estimación entre 0,6 y 0,8 puntos de capacidad más alta que uno con poca carga del mismo mes.",
      "Aerosols are particles in the air, such as dust or smoke. Under a clear sky, a day heavy in aerosols or in water vapour leaves the estimate 0.6 to 0.8 points of capacity higher than a light day of the same month.")),
    h("p", {}, t("Juntos explicarían unos 8 de los 361 GWh de brecha de la versión 1.2 de los datos (entre 5,9 y 9,8), la mayor parte por la humedad. El cálculo tiende a exagerar. Que expliquen poco no convierte el resto en vertimiento: sigue siendo una brecha no explicada.",
      "Together they would explain about 8 of the 361 GWh gap in version 1.2 of the data (between 5.9 and 9.8), most of it from water vapour. The calculation tends to overstate it. That they explain little does not turn the rest into curtailment: it is still an unexplained gap.")),
    h("p", {}, t("Probamos una corrección con una regla escrita antes y no la cumplió: el error de una central promedio baja de 7,09 a 7,06 puntos, cuando pedíamos al menos 0,10 menos, y el sesgo a mediodía empeora. La estimación publicada no cambió.",
      "We tried a correction under a rule written beforehand and it did not meet it: the error of an average plant falls from 7.09 to 7.06 points, when we required at least 0.10 less, and the midday bias gets worse. The published estimate did not change.")),
    deep(t("resultados de la corrección y dudas", "results of the correction and doubts"),
      h("h3", {}, title), table(title, ["", t("Versión 4, publicada", "Version 4, published"), t("Con la corrección", "With the correction")],
        [[t("Error, central promedio", "Error, average plant"), num(7.094, 3), num(7.056, 3)], [t("Error, flota", "Error, fleet"), num(3.602, 3), num(3.56, 3)],
          [t("Sesgo a mediodía, central promedio", "Midday bias, average plant"), num(1.873, 3), num(1.918, 3)], [t("Sesgo a mediodía, flota", "Midday bias, fleet"), num(3.462, 3), num(3.493, 3)]]),
      h("p", { class: "note" }, t("Puntos de capacidad, en horas sin restricción.", "Points of capacity, in unrestricted hours.")),
      h("ul", { class: "points" },
        h("li", {}, t("En el Norte Grande y el Norte Chico, donde está la mayor parte de la brecha, la evidencia es débil: al dejar solo las horas con pocas nubes según ERA5, ningún efecto se repite en los dos grupos de centrales.", "In the far north and the near north, where most of the gap is, the evidence is weak: when only hours with few clouds according to ERA5 are kept, no effect repeats in both groups of plants.")),
        h("li", {}, t("El origen más probable es la luz directa del satélite, que reacciona menos a los aerosoles y a la humedad que la de un segundo producto, NSRDB. Esperábamos ver lo mismo en la radiación total y no ocurrió.", "The most likely origin is the direct light of the satellite product, which reacts less to aerosols and water vapour than that of a second product, NSRDB. We expected the same in total radiation, and it did not happen.")),
        h("li", {}, t("Parte del efecto podría ser polvo sobre los paneles. La lluvia no lo confirma.", "Part of the effect could be dust on the panels. Rain does not confirm it.")),
        h("li", {}, t("Los aerosoles y la humedad vienen de modelos, CAMS y ERA5, con celdas de 40 y 25 km. No hay mediciones en tierra.", "Aerosols and water vapour come from models, CAMS and ERA5, with cells of 40 and 25 km. There are no ground measurements."))),
    ));
}

const SIDES = ["morning", "afternoon"] as const;
function hills(rows: Research["hills"]["rows"]) {
  const steps = [...new Set(rows.map((r) => r.hidden))], color = { morning: "var(--sun)", afternoon: "var(--available)" }, name = { morning: t("Mañana", "Morning"), afternoon: t("Tarde", "Afternoon") };
  const label = (k: string) => (k === "0" ? t("Nada", "None") : k === "100" ? t("Todo", "All") : `${k.replace("-", "–")} %`), get = (k: string, a: string) => rows.find((r) => r.hidden === k && r.side === a)!;
  const tk = ticks(0, Math.max(...rows.map((r) => r.bias)));
  return chart({
    title: t("Cuánto estima de más el modelo según cuánto sol tapa el cerro", "How much the model reads high, by how much sun the hill hides"),
    note: t("Puntos de capacidad. Horas sin restricción con el sol entre 5° y 10° de altura.", "Points of capacity. Unrestricted hours with the sun between 5° and 10° high."),
    legend: SIDES.map((a) => ({ color: color[a], label: name[a], kind: "bar" as const })), height: 260, count: steps.length,
    draw(w, height) {
      const x0 = 36, y = scale(0, tk.at(-1)!, height - 44, 10), slot = (w - x0) / steps.length, bw = Math.min(28, slot * 0.36);
      return {
        body: [...yAxis(tk, y, x0, w, (v) => num(v)), ...steps.flatMap((k, i) => [...SIDES.map((a, j) => column(x0 + slot * (i + 0.5) + (j ? 1 : -1 - bw), bw, y(0), y(get(k, a).bias), color[a])),
          s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 26, "text-anchor": "middle" }, label(k))]),
          s("text", { class: "tick", x: x0 + (w - x0) / 2, y: height - 6, "text-anchor": "middle" }, t("Parte de la hora con el sol tapado", "Share of the hour with the sun hidden"))],
        hit: (m) => (m < x0 ? -1 : Math.min(steps.length - 1, Math.floor((m - x0) / slot))),
        mark: (i) => ({ x: x0 + slot * (i + 0.5), y: 40, el: s("rect", { class: "hover", x: x0 + slot * i, width: slot, y: 10, height: height - 54 }) }),
      };
    },
    tip: (i) => ({ head: label(steps[i]), rows: SIDES.map((a) => ({ color: color[a], label: name[a], value: t(`${signed(get(steps[i], a).bias)} puntos, ${get(steps[i], a).plants} centrales`, `${signed(get(steps[i], a).bias)} points, ${get(steps[i], a).plants} plants`) })) }),
    table: { head: [t("Sol tapado", "Sun hidden"), ...SIDES.flatMap((a) => [name[a], t("Horas", "Hours"), t("Centrales", "Plants")])], rows: steps.map((k) => [label(k), ...SIDES.flatMap((a) => [signed(get(k, a).bias, 2), num(get(k, a).hours), num(get(k, a).plants)])]) },
  });
}

/** Loss above 36 km/h in the confirmation plants, by zone and mount: a dot with its band. */
function wind(x: Research) {
  const zones: [string, string][] = [["norte_grande", t("Norte Grande", "Far north")], ["norte_chico", t("Norte Chico", "Near north")], ["centro", t("Centro", "Centre")], ["sur", t("Sur", "South")]];
  const mounts = ["tracker", "fixed"] as const, color = { tracker: "var(--registry)", fixed: "var(--injected)" }, kind = { tracker: t("Con seguidor", "With tracker"), fixed: t("Fijas", "Fixed") };
  const rows = zones.flatMap(([k, label]) => mounts.map((m) => ({ label, m, g: x.wind.confirmation[k][m].at(-1)! })));
  const all = rows.flatMap((r) => r.g.band!), tk = ticks(Math.min(...all), Math.max(...all)), band = (g: Gust) => range(num(g.band![0], 1), num(g.band![1], 1));
  return chart({
    title: t("Pérdida con ráfagas sobre 36 km/h, por zona", "Loss at gusts above 36 km/h, by zone"),
    note: t("Puntos de capacidad, con su intervalo de 90 %. Si el intervalo toca el cero, no hay pérdida demostrada.", "Points of capacity, with a 90 % interval. If the interval touches zero, no loss is shown."),
    legend: [...mounts.map((m) => ({ color: color[m], label: kind[m], kind: "bar" as const })), { color: "var(--ink)", label: t("intervalo de 90 %", "90 % interval"), kind: "whisker" as const }], height: 280, count: rows.length,
    draw(w, height) {
      const x0 = 36, y = scale(tk[0], tk.at(-1)!, height - 36, 10), slot = (w - x0) / zones.length, at = (i: number) => x0 + slot * (Math.floor(i / 2) + (i % 2 ? 0.64 : 0.36));
      return {
        body: [...yAxis(tk, y, x0, w, (v) => num(v)), ...zones.flatMap(([, l], i) => (w < 480 ? l.split(" ") : [l]).map((word, j) => s("text", { class: "tick", x: x0 + slot * (i + 0.5), y: height - 18 + j * 13, "text-anchor": "middle" }, word))),
          ...rows.flatMap((r, i) => [s("path", { class: "whisker", d: `M${at(i) - 4} ${y(r.g.band![0])}h8M${at(i) - 4} ${y(r.g.band![1])}h8M${at(i)} ${y(r.g.band![0])}V${y(r.g.band![1])}` }), s("circle", { class: "dot", cx: at(i), cy: y(r.g.loss!), r: 5, fill: color[r.m] })])],
        hit: (m) => (m < x0 ? -1 : rows.map((_, i) => Math.abs(at(i) - m)).reduce((b, d, i, a) => (d < a[b] ? i : b), 0)),
        mark: (i) => ({ x: at(i), y: 40, el: s("line", { class: "cross", x1: at(i), x2: at(i), y1: 10, y2: height - 36 }) }),
      };
    },
    tip: (i) => ({ head: `${rows[i].label}, ${kind[rows[i].m].toLowerCase()}`, rows: [{ color: color[rows[i].m], label: t("Pérdida", "Loss"), value: `${signed(rows[i].g.loss!)} (${band(rows[i].g)})` }, { label: t("Centrales y días", "Plants and days"), value: `${rows[i].g.plants}, ${rows[i].g.days}` }] }),
    table: { head: [t("Zona", "Zone"), t("Montaje", "Mount"), t("Pérdida", "Loss"), t("Intervalo", "Interval"), t("Centrales", "Plants"), t("Días", "Days"), t("Horas", "Hours")],
      rows: rows.map((r) => [r.label, kind[r.m], signed(r.g.loss!), band(r.g), num(r.g.plants), num(r.g.days), num(r.g.hours)]) },
  });
}

const gusts = (title: string, g: Gust[]) => [h("h3", {}, title), table(title, [t("Ráfaga", "Gust"), t("Pérdida, puntos de capacidad", "Loss, points of capacity"), t("Intervalo de 90 %", "90 % interval"), t("Centrales", "Plants"), t("Días", "Days")],
  g.map((r) => [r.to_kmh ? `${r.from_kmh}–${r.to_kmh} km/h` : t(`Más de ${r.from_kmh} km/h`, `Over ${r.from_kmh} km/h`), signed(r.loss!), range(num(r.band![0], 1), num(r.band![1], 1)), num(r.plants), num(r.days)]))];

function candidates(x: Research) {
  const c = x.candidates, name: Record<string, string> = { base: t("Versión 4, publicada", "Version 4, published"), H: t("Cerros, con nuevo ajuste", "Hills, fitted again"), O: t("Árboles y construcciones", "Trees and buildings"), HO: t("Ambos", "Both"), L: t("Cerros, sin nuevo ajuste", "Hills, not fitted again") };
  const row = (k: "base" | "H" | "O" | "HO" | "L"): Child[] => { const v: Candidate = c[k], r = v.rule;
    return [name[k], num(v.plant.mae, 3), num(v.fleet.mae, 3), num(v.plant.midday_bias, 3), num(v.fleet.midday_bias, 3), r ? yes(r.error_falls) : "–", r ? yes(r.by_enough) : "–", r ? yes(r.bias_no_worse) : "–"]; };
  const title = t("Las correcciones que probamos", "The corrections we tried");
  return [h("h3", {}, title), table(title, [t("Candidata", "Candidate"), t("Error, central", "Error, plant"), t("Error, flota", "Error, fleet"), t("Sesgo a mediodía, central", "Midday bias, plant"), t("Sesgo a mediodía, flota", "Midday bias, fleet"), t("Baja el error", "Error falls"), t("Baja 0,05 o más", "Falls 0.05 or more"), t("Sin más sesgo", "No more bias")],
    (["base", "H", "O", "HO", "L"] as const).map(row)),
    h("p", { class: "note" }, t(`% de la capacidad, en ${num(c.hours)} horas de ${c.plants} centrales de desarrollo. La última se diseñó después de ver fallar a las otras. Como ninguna cumplió, no se usaron los meses de prueba.`,
      `% of capacity, over ${num(c.hours)} hours of ${c.plants} development plants. The last one was designed after seeing the others fail. As none met the rules, the test months were not used.`))];
}

function studies() {
  const only = t("Solo el resumen. ", "Abstract only. "), record = t("Solo la ficha. ", "Record only. "), tested = t("Medido aquí", "Measured here"), next = t("Pendiente", "Next"), used = t("En uso", "In use"), context = t("Contexto", "Context");
  const rows: [Child, string, string][] = [
    [doi("10.3390/app162412457", "Sánchez Soler et al., 2026"), t("Pérdidas de seguidores por viento en Atacama: 2,18 a 2,48 % al año, 7,62 % en el peor mes. Nos dio los umbrales de 40 y 50 km/h.", "Tracker losses from wind in Atacama: 2.18 to 2.48 % a year, 7.62 % in the worst month. It gave us the 40 and 50 km/h thresholds."), tested],
    [doi("10.1038/s41598-017-13761-x", "Molina, Falvey y Rondanelli, 2017"), t("Base de radiación solar de Chile, 2004 a 2016, a 90 m. Su error horario es 20,8 % y sobreestima más con nubes que despejado, igual que vimos nosotros. No cubre nuestros meses.", "Solar radiation database for Chile, 2004 to 2016, at 90 m. Its hourly error is 20.8 % and it reads higher under cloud than in clear sky, as we found. It does not cover our months."), context],
    [doi("10.1038/s41598-018-32291-8", "Cordero et al., 2018"), t("Suciedad en un año sin limpiar: 39 % en Arica, 18 % en Iquique y 3 % o menos en Calama, Copiapó y La Serena. La lluvia y el rocío limpian. La costa norte necesita su propia corrección.", "Soiling after a year without cleaning: 39 % in Arica, 18 % in Iquique and 3 % or less in Calama, Copiapó and La Serena. Rain and dew clean. The northern coast needs its own correction."), next],
    [doi("10.3390/en13153819", "Olivares et al., 2020"), t("Suciedad en la costa de Antofagasta: 19 % menos de corriente tras cuatro meses. El polvo se acumula cada vez más lento, lo que da la forma de la curva.", "Soiling on the coast of Antofagasta: 19 % less current after four months. Dust builds up more and more slowly, which gives the shape of the curve."), next],
    [doi("10.1016/j.renene.2024.120317", "Micheli et al., 2024"), only + t("El tope del inversor esconde la suciedad: hasta 1 punto. Nuestro ajuste ya aplica el tope después de las pérdidas.", "The inverter limit hides soiling: up to 1 point. Our fit already applies the limit after the losses."), used],
    [doi("10.1016/j.solener.2021.07.007", "Ascencio-Vásquez et al., 2021"), only + t("Perfiles diarios típicos de la flota chilena, 2014 a 2019, que identifican el montaje de cada central. Sirve para revisar el que nosotros deducimos.", "Typical daily profiles of the Chilean fleet, 2014 to 2019, which identify the mount of each plant. Useful to check the one we infer."), next],
    [doi("10.5281/zenodo.21652187", "Reyes Cerda y Cea Morales, 2026"), t("El registro oficial ya limpio y con erratas, 2022 a 2026. Lo comparamos hora por hora con nuestra lectura en 73 centrales: coinciden.", "The official registry cleaned, with errata, 2022 to 2026. We compared it hour by hour with our reading at 73 plants: they agree."), used],
    [doi("10.1016/j.renene.2019.10.005", "Del Hoyo, Rondanelli y Escobar, 2020"), record + t("Pérdidas por aerosoles en Santiago. Apunta a la zona Centro, que por sí sola no pasa la prueba 3. Medimos el efecto en todo el país y no conviene corregirlo por separado.", "Losses from aerosols in Santiago. It points at the central zone, which on its own does not pass test 3. We measured the effect across the country, and correcting it on its own is not worthwhile."), tested],
    [doi("10.1016/j.renene.2018.12.014", "Trigo-González et al., 2019"), record + t("Producción horaria con una regresión que se traslada entre sitios. Serviría como segundo método.", "Hourly output from a regression that transfers between sites. It could serve as a second method."), next],
    [doi("10.3390/en19020334", "Soto-Valle y Usuba, 2026"), t("Reducciones de energía eólica, 2022 a 2025: de 7 a 13 % de la producción posible. Muestra el mismo problema fuera de lo solar.", "Wind power curtailment, 2022 to 2025: from 7 to 13 % of possible output. It shows the same problem beyond solar."), context],
    [doi("10.3390/en14175352", "Castillejo-Cuberos, Cardemil y Escobar, 2021"), only + t("Irradiancia durante el eclipse de 2019 en ocho estaciones. Un método para separar atmósfera y geometría.", "Irradiance during the 2019 eclipse at eight stations. A method to separate atmosphere and geometry."), context],
  ];
  return h("div", { class: "studies" }, table(t("Estudios revisados", "Studies reviewed"), [t("Estudio", "Study"), t("Qué aporta", "What it adds"), t("Estado", "Status")], rows));
}
