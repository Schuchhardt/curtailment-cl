# Web viewer

Static site (Vite, TypeScript, no framework, hand-made SVG charts). Spanish by default, English toggle.

```sh
uv run curtailment all                             # data/ (hourly, plants, gates, findings, siting)
uv run python -m curtailment_cl.export      # data/ -> web/public/data (compact JSON; versioned only as web/data.tar.gz)
cd web && npm ci
npm run dev                                 # local site
npm run build                               # web/dist, relative paths: works under any folder, e.g. GitHub Pages
npm test -- /tmp/shots                      # browser check of web/dist; the folder for screenshots is optional
```

- The export stops if `gates.json` or `findings.json` were made from other hourly data.
- First load is `overview.json` or `plants.json` plus the code. Hourly data is one file per plant, read on demand.
- `npm test` needs Playwright with Chromium (local or global) and `uv`: it compares values on screen with the parquet files.
- Two depths of reading (`src/depth.ts`): the simple pictures (`src/simple.ts`) are always on screen; the technical detail folds under each one, and the
  “Abrir todo el detalle técnico” button under the title opens all of it. Numbers of both layers come from the same files.
- Motion only illustrates: it stops with “reduce motion”, loops can be paused, and every chart keeps its table.
- The home equivalence uses 2,074 kWh a year per home (Ministerio de Energía, 2018). Zone outlines: Natural Earth, public domain.
- Every text sits in the code in both languages: `t("español", "English")`. Data reaches the page only as text nodes (`src/dom.ts`).
- Maps (`src/sky.ts`): `public/positions.json` holds positions and zone outlines. It is versioned, apart from the export; rewrite it with
  `uv run --with shapely tools/plant_positions.py` when plants are added or `overrides.json` moves one (it reads the plants of `web/data.tar.gz`, so run `npm run pack` first).
- Section “before April 2025” (`src/history.ts`): `public/history.json`, versioned apart from the export. Rewrite it with `uv run python -m curtailment_cl.history publish`.
- Satellite view of a plant: set `GOOGLE_MAPS_API_KEY` in `.env.local` at the root of the repository (outside git) or, in Vercel, as an environment
  variable of the project. `vite.config.ts` lets only the names that start with `GOOGLE_MAPS_` reach the page. The key is visible in the page: restrict it to the Maps Embed API and to the site's domain. Google is contacted
  only when the reader opens the view. Without a key the page shows only a link to Google Maps.
- Chart colours: registry orange, physical estimate blue, injected green, control plants grey, surplus yellow, lines pink, in both themes (`src/style.css`).
- No dataset? The main README has a sample that needs no key ("Probar sin key, con la muestra").

## Deploy

The site is public at <https://curtailment-cl.vercel.app>. Every push to `main` deploys it: Vercel builds the folder `web` with
`npm run build:site`, which unpacks `web/data.tar.gz` and runs the normal build (`web/vercel.json`). Vercel has no access to the raw
data, so new figures reach the site only through that file. Pushes to `claude/*` branches do not deploy. To undo a bad deploy, use
Instant Rollback in the Vercel project, then fix `main`.

```sh
uv run curtailment all && uv run python -m curtailment_cl.export
cd web && npm run pack          # public/data -> data.tar.gz (about 28 MB; commit it only when the data change)
```
