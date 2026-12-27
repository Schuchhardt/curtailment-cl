# Web viewer

Static site (Vite, TypeScript, no framework, hand-made SVG charts). Spanish by default, English toggle.

```sh
uv run curtailment all                             # data/ (hourly, plants, gates, findings, siting)
uv run python -m curtailment_cl.export      # data/ -> web/public/data (compact JSON, not versioned)
cd web && npm ci
npm run dev                                 # local site
npm run build                               # web/dist, relative paths: works under any folder, e.g. GitHub Pages
npm test -- /tmp/shots                      # browser check of web/dist; the folder for screenshots is optional
```

- The export stops if `gates.json` or `findings.json` were made from other hourly data.
- First load is `overview.json` or `plants.json` plus the code. Hourly data is one file per plant, read on demand.
- `npm test` needs Playwright with Chromium (local or global) and `uv`: it compares values on screen with the parquet files.
- Every text sits in the code in both languages: `t("español", "English")`. Data reaches the page only as text nodes (`src/dom.ts`).
- Chart colours: registry orange, physical estimate blue, injected green, control plants grey, in both themes (`src/style.css`).
- No dataset? The main README has a sample that needs no key ("Probar sin key, con la muestra").

## Deploy

`tools/deploy_vercel.sh` uploads `web/dist`, data included, to a Vercel project. It stops if any address of the project is open to
everyone, because the findings wait for the Coordinador's review. To make the site public after that, turn off Vercel Authentication in
the project settings; later deploys then need `RELEASE_APPROVED=true`.
