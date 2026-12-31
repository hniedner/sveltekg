import { svelte } from "@sveltejs/vite-plugin-svelte";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { defineConfig, type Plugin, type Rolldown } from "vite";

// Vite warns in every application's build of a chunk above 500 kB, minified; this leaves room for another minifier. What
// comes near it is to be taken apart, as the layouts were, and not to be let through by a higher number
const MOST = 470_000;
// What a page loads with GraphView before any graph is shown, Svelte with it, compressed (47 kB in December 2026).
// Where it jumps, a file of the page imports a value from one that belongs to the drawing, and all that this one needs
const WITH_THE_PAGE = 50_000;
const ALONE = join(import.meta.dirname, "../src/lib/GraphView.svelte");

// A file, and all that the browser fetches with it at once
function withImports(
  bundle: Rolldown.OutputBundle,
  name: string,
  found = new Map<string, string>(),
): Map<string, string> {
  const file = bundle[name];
  if (file?.type !== "chunk" || found.has(name)) return found;
  found.set(name, file.code);
  for (const next of file.imports) withImports(bundle, next, found);
  return found;
}

const withinBudget: Plugin = {
  name: "within-budget",
  writeBundle(_, bundle) {
    for (const chunk of Object.values(bundle))
      if (chunk.type === "chunk" && chunk.code.length > MOST)
        this.error(
          `${chunk.fileName} has ${chunk.code.length} bytes; more than ${MOST} is too large for one chunk`,
        );
    const alone = Object.values(bundle).find(
      (one) => one.type === "chunk" && one.facadeModuleId === ALONE,
    );
    const files = withImports(bundle, alone?.fileName ?? "");
    const size = [...files.values()].reduce(
      (sum, code) => sum + gzipSync(code).length,
      0,
    );
    if (size === 0 || size > WITH_THE_PAGE)
      this.error(
        `GraphView loads ${size} bytes with the page; it may be 1 to ${WITH_THE_PAGE}: ${[...files.keys()].join(", ")}`,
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
        ALONE,
      ],
    },
  },
});
