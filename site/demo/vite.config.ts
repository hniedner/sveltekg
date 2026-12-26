import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { highlight } from "./highlight.ts";

// The test site's listener for violations of the policy, as a plain file: nothing else of that site is published
const listener: Plugin = {
  name: "demo-listener",
  generateBundle() {
    const file = join(import.meta.dirname, "..", "public", "csp-listener.js");
    this.emitFile({
      type: "asset",
      fileName: "csp-listener.js",
      source: readFileSync(file),
    });
  },
};

// What the page says of the package is read from its manifest: the one place for the repository's address
const { name, version, repository } = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "..", "package.json"), "utf8"),
) as { name: string; version: string; repository: { url: string } };

// The demo page, the only folder that goes to GitHub Pages. Its addresses are relative: Pages has it under /sveltekg/
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  publicDir: false,
  define: {
    PACKAGE: JSON.stringify(`${name}@${version}`),
    REPOSITORY: JSON.stringify(repository.url.replace(/^git\+|\.git$/g, "")),
  },
  plugins: [
    highlight(),
    svelte({ configFile: "../../svelte.config.js" }),
    listener,
  ],
  build: {
    // The strict policy refuses a data: address, which Vite writes for a small file by default
    assetsInlineLimit: 0,
    outDir: join(import.meta.dirname, "..", "dist", "demo"),
    emptyOutDir: true,
  },
});
