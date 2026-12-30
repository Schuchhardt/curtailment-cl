# Web viewer

Astro site with TypeScript and hand-made SVG charts. Spanish at the root, English under `/en`.

Every page is written as complete HTML on the server when the site is built (about 1,700: one per plant and per busbar, in both languages), so it can be
read and indexed without JavaScript. The data change once a month, so there is nothing to compute on each visit. In the browser, `src/client.ts` builds the
same view again with live controls and charts at their real width. Both sides run the same code: `src/views.ts` and the views it lists.

```sh
uv run curtailment all                             # data/ (hourly, plants, gates, findings, siting)
uv run python -m curtailment_cl.export      # data/ -> web/public/data (compact JSON; a file of each release, not in git)
cd web && npm ci
npm run dev                                 # local site
npm run build                               # web/dist, to be served from the root of a domain
npm test -- /tmp/shots                      # HTML of every page, then a browser; the folder for screenshots is optional
```

- Addresses are in `src/links.ts`: `/planta/2108?dia=2026-10-20`, `/emplazamiento/d-almagro-110`, `/metodo`. The old ones (`#/planta/2108`) are redirected in the browser.
- `src/server.ts` gives each page its title, description and structured data, and lists the pages for the build and `sitemap.xml`. `test/pages.mjs` checks them all.
- `src/text.ts` holds what each page says in plain sentences, in both languages, with its figures taken from the data. The page shows it at the end, and the same
  text makes the Markdown version (`/planta/2108.md`), `/llms.txt` and `/llms-full.txt` (`/en/…` in English). Edit it there, never in the output.
- Do not block `/data/` in `robots.txt`: crawlers that run the page need it.
- Code that measures, animates or listens must not run on the server: guard it with `SERVER` (`src/dom.ts`).
- Search on the map (`src/finder.ts`): drawn from `public/positions.json`, without any outside service.
- The export stops if `gates.json` or `findings.json` were made from other hourly data.
- The browser reads `overview.json` or `plants.json` again for the controls. Hourly data is one file per plant, read by its own page.
- `npm test` needs Playwright with Chromium (local or global) and `uv`: it compares values on screen with the parquet files.
- Two depths of reading (`src/depth.ts`): the simple pictures (`src/simple.ts`) are always on screen; the technical detail folds under each one, and the
  “Abrir todo el detalle técnico” button under the title opens all of it. Numbers of both layers come from the same files.
- Motion only illustrates: it stops with “reduce motion”, loops can be paused, and every chart keeps its table.
- The home equivalence uses 2,074 kWh a year per home (Ministerio de Energía, 2018). Zone outlines: Natural Earth, public domain.
- Words: in Spanish the site says «central» (never «planta», which stays in addresses and keys), «brecha estimada» for estimated available minus injected energy, and
  «brecha no explicada» while a validation test fails. Say «vertimiento» only for the general concept, never for a gap. In English: “plant”, “estimated gap”, “test”.
- Every text sits in the code in both languages: `t("español", "English")`. Data reaches the page only as text nodes (`src/dom.ts`).
- Maps (`src/sky.ts`): `public/positions.json` holds positions and zone outlines. It is versioned, apart from the export; rewrite it with
  `uv run --with shapely tools/plant_positions.py` when plants are added or `overrides.json` moves one (it reads `public/data/plants.json`, so run the export or `node data.mjs` first).
- Section “before April 2025” (`src/history.ts`): `public/history.json`, versioned apart from the export. Rewrite it with `uv run python -m curtailment_cl.history publish`.
- Wind, hills, trees and buildings (`src/research.ts`, `src/around.ts`): `public/research.json` and `public/surroundings.json`, versioned apart from the export and
  written by `tools/site/results.py`. The published estimate does not use them.
- Satellite view of a plant: set `GOOGLE_MAPS_API_KEY` in `.env.local` at the root of the repository (outside git) or, in Vercel, as an environment
  variable of the project. `astro.config.mjs` lets only this one reach the page. The key is visible in the page: restrict it to the Maps Embed API and to the site's domain. Google is contacted
  only when the reader opens the view. Without a key the page shows only a link to Google Maps.
- Chart colours: registry orange, physical estimate blue, injected green, control plants grey, surplus yellow, lines pink, in both themes (`src/style.css`).
- No dataset? The main README has a sample that needs no key ("Probar sin key, con la muestra").

## Deploy

The site is public at <https://vertimiento.cl>. Every push to `main` deploys it: Vercel builds the folder `web` with
`npm run build:site`. It downloads the figures of the release named in `web/data.json`, checks them (`web/data.mjs`) and runs the normal build. Vercel
has no access to the raw data, so new figures reach the site only through a release. The monthly workflow changes `data.json` by itself. Pushes to `claude/*` branches do not deploy. To undo a bad deploy, use
Instant Rollback in the Vercel project, then fix `main`.

```sh
# After a build by hand
uv run python -m curtailment_cl.export && uv run python -m curtailment_cl.release --version v1.2
gh release create v1.2 dist/* --notes-file dist-notes.md
uv run python -m curtailment_cl.release --point-site v1.2     # then commit web/data.json
```
