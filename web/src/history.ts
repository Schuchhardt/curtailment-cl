/** January 2024 to March 2025: a series of its own, written by curtailment_cl/history.py. Only hours with a registry entry are shown. */
import { monthlyBars, table } from "./chart";
import { deep } from "./depth";
import { gwh, h, monthName, monthShort, num, range, t, type Child } from "./dom";
import type { History } from "./data";

const mark = (ok: boolean) => h("span", { class: ok ? "ok" : "no" }, h("span", { "aria-hidden": "true" }, ok ? "✓ " : "✕ "), ok ? t("Pasa", "Pass") : t("No pasa", "Fail"));
const signed = (v: number, k = 0) => (v > 0 ? "+" : "") + num(v, k);
/** "2024" for a whole year, "ene–mar 2025" for a part of it. */
const span = (a: string, b: string) => (a.endsWith("-01") && b.endsWith("-12") ? a.slice(0, 4) : `${monthShort(a)}–${monthShort(b)} ${b.slice(0, 4)}`);

export function history(x: History | null): Child {
  if (!x) return null;
  const months = Object.keys(x.months), G = x.gap, out = x.years.filter((y) => !y.joined), late = x.years.flatMap((y) => y.months_outside);
  const from = monthName(months[0]), to = monthName(months.at(-1)!), left = out.map((y) => span(y.from, y.to)).join(t(" y ", " and "));
  return h("section", { id: "history" }, h("h2", {}, t("¿Y antes de abril de 2025?", "And before April 2025?")),
    h("p", { class: "lead" }, t(`Entre ${from} y ${to} el registro oficial anotó ${gwh(x.registry)} GWh en ${x.listed} centrales comparables. En esas mismas horas, la brecha estimada es de ${gwh(G.gap)} GWh, con un intervalo de ${range(gwh(G.low), gwh(G.high))}.`, `From ${from} to ${to} the official registry recorded ${gwh(x.registry)} GWh in ${x.listed} comparable plants. In those same hours the estimated gap is ${gwh(G.gap)} GWh, with an interval of ${range(gwh(G.low), gwh(G.high))}.`)),
    h("div", { class: "aside" }, h("h3", {}, t("Es una serie aparte y una prueba no pasa", "This is a separate series and one test fails")),
      h("p", {}, t("Usa otro producto satelital, así que no se suma a las cifras de arriba ni sirve para medir un cambio entre ambas.",
        "It uses another satellite product, so it is not added to the figures above and cannot measure a change between the two.")),
      h("p", {}, t("En este período falla la prueba 4, la que usa centrales de control. Por eso aquí solo se muestran las horas con registro, y no las de precio cero sin registro.", "Test 4, the one with control plants, fails in this period. That is why only hours with a registry entry are shown here, and not the zero-price hours without one."))),
    h("div", { class: "charts" }, monthlyBars({
      title: t("Registro oficial y brecha estimada por mes, serie histórica", "Official registry and estimated gap by month, historical series"),
      note: t("GWh, en las horas con registro, sin el sesgo del modelo. La banda mensual suma los límites de cada hora y es más ancha que un intervalo de 90 %.",
        "GWh, in hours with a registry entry, net of model bias. The monthly band adds up hourly limits and is wider than a 90 % interval."),
      months, unit: "GWh", fmt: (v) => num(v), name: monthName, short: monthShort, band: t("banda 5–95 %", "5–95 % band"),
      series: [{ label: t("Registro oficial", "Official registry"), color: "var(--registry)", value: (m) => x.months[m].registry / 1e3 },
               { label: t("Brecha estimada", "Estimated gap"), color: "var(--available)", value: (m) => x.months[m].gap / 1e3, band: (m) => [x.months[m].low / 1e3, x.months[m].high / 1e3] }],
    })),
    deep(t("las cuatro pruebas en cada período, también los que no se publican", "the four tests in each period, including those not published"),
      h("p", {}, t(`Calculamos también ${left}. No se incorporan a la serie: en esas horas la brecha estimada supera al registro en más de 15 %, el límite de la prueba 3. Los datos no permiten saber si el registro anotó de menos o si el modelo estima de más.`, `We also calculated ${left}. They are not added to the series: in those hours the estimated gap exceeds the registry by more than 15 %, the limit of test 3. The data cannot tell whether the registry recorded too little or the model estimates too much.`)),
      table(t("Pruebas por período", "Tests by period"),
        [t("Período", "Period"), t("1. Error medio de la flota", "1. Mean fleet error"), t("1. Sesgo", "1. Bias"), t("2. Segundo método", "2. Second method"), t("3. Brecha contra registro", "3. Gap against registry"), t("4. Control", "4. Control"), t("Se publica", "Published")],
        x.years.map((y) => [span(y.from, y.to), [num(y.mae, 1), " % ", mark(y.passes[0])], `${signed(y.bias, 1)} %`, mark(y.passes[1]),
          [`${signed((y.ratio - 1) * 100)} % `, mark(y.passes[2])], mark(y.passes[3]), y.joined ? t("Sí", "Yes") : "No"])),
      h("p", { class: "note" }, late.length ? t(`Meses fuera del límite de la prueba 1: ${late.map(monthName).join(" y ")}. `, `Months outside the limit of test 1: ${late.map(monthName).join(" and ")}. `) : null,
        late.includes("2025-02") && t("En febrero de 2025 pesa el apagón nacional del 25 y 26. ", "February 2025 includes the national blackout of the 25th and 26th. "),
        t("En esta tabla la brecha no descuenta el sesgo del modelo, igual que en las pruebas de más abajo. ", "In this table the gap is not net of model bias, as in the tests below. "),
        t("Faltan PFV Bolero y las centrales que cerraron. Los precios anteriores al 15 de julio de 2024 se asociaron por el nombre oficial de la barra. ", "PFV Bolero and plants that closed are missing. Prices before 15 July 2024 were matched by the official name of the busbar. "),
        h("a", { href: "https://github.com/Schuchhardt/curtailment-cl/blob/main/docs/HISTORY_PROTOCOL.md" }, t("Reglas y resultados completos", "Full rules and results")))));
}
