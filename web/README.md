# Web viewer

Static site (Vite, TypeScript, no framework, hand-made SVG charts). Spanish by default, English toggle.

```sh
curtailment all                             # data/ (hourly, plants, gates, findings, siting)
uv run python -m curtailment_cl.export      # data/ -> web/public/data (compact JSON, not versioned)
cd web && npm ci
npm run dev                                 # local site
npm run build                               # web/dist, relative paths: works under any folder, e.g. GitHub Pages
npm test -- /tmp/shots                      # browser check of web/dist; the folder for screenshots is optional
```

- The export stops if `gates.json` or `findings.json` were made from other hourly data.
- The month x hour price table and the 1-24 h cost curve are computed from `data/raw/marginal_cost`, which is not in git.
  Without it the siting view keeps the ranking and offers only the running hours present in `siting.json`.
- First load is `overview.json` or `plants.json` plus the code. Hourly data is one file per plant and month, read on demand.
- `npm test` needs Playwright with Chromium (local or global) and `uv`: it compares values on screen with the parquet files.
- Every text sits in the code in both languages: `t("español", "English")`. Data reaches the page only as text nodes (`src/dom.ts`).
- Chart colours: registry orange, physical estimate blue, injected green, control plants grey, in both themes (`src/style.css`).
