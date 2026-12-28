import { defineConfig } from "vite";

// Relative base: the same build works at a domain root and under https://<user>.github.io/<repo>/
export default defineConfig({ base: "./", envDir: "..", envPrefix: ["VITE_", "GOOGLE_MAPS_"] });
