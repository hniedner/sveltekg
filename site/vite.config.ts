import { svelte } from "@sveltejs/vite-plugin-svelte";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";

// Vite warns in every application's build of a chunk above 500 kB, minified; this leaves room for another minifier. What
// comes near it is to be taken apart, as the layouts were, and not to be let through by a higher number
const MOST = 470_000;
const withinBudget: Plugin = {
  name: "within-budget",
  writeBundle(_, bundle) {
    for (const chunk of Object.values(bundle))
      if (chunk.type === "chunk" && chunk.code.length > MOST)
        this.error(
          `${chunk.fileName} has ${chunk.code.length} bytes; more than ${MOST} is too large for one chunk`,
        );
  },
};

// Builds the pages of site/ into site/dist, the folder site/server.ts serves.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [svelte({ configFile: "../svelte.config.js" }), withinBudget],
  build: {
    rollupOptions: {
      input: [
        join(import.meta.dirname, "index.html"),
        join(import.meta.dirname, "canary.html"),
      ],
    },
  },
});
