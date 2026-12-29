import { defineConfig } from "astro/config";
import { loadEnv } from "vite";

// Only this key reaches the page, and it is public there: see "Satellite view" in README.md
const { GOOGLE_MAPS_API_KEY } = loadEnv("production", "..", "GOOGLE_MAPS_");

// Every page is written as HTML when the site is built: /planta/2108.html is served as /planta/2108
export default defineConfig({
  site: "https://vertimiento.cl", output: "static", trailingSlash: "never", build: { format: "file" }, devToolbar: { enabled: false },
  vite: { define: { __MAPS_KEY__: JSON.stringify(GOOGLE_MAPS_API_KEY ?? "") } },
});
