import { svelte } from "@sveltejs/vite-plugin-svelte";
import { join } from "node:path";
import { defineConfig } from "vite";

// Builds the pages of site/ into site/dist, the folder site/server.ts serves.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [svelte({ configFile: "../svelte.config.js" })],
  build: {
    rollupOptions: {
      input: [
        join(import.meta.dirname, "index.html"),
        join(import.meta.dirname, "canary.html"),
      ],
    },
  },
});
