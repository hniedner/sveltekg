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

// What the page says of the package is read from its manifest: the one place for the repository's and the homepage's
// address
const { name, version, repository, homepage } = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "..", "package.json"), "utf8"),
) as {
  name: string;
  version: string;
  repository: { url: string };
  homepage: string;
};

// The page's one sentence, which a shared link shows too
const SENTENCE =
  "A graph view for Svelte 5 applications that show knowledge graphs, ontologies and terminologies: people search them, walk through them and read them as text.";

// For search engines and shared links, which read no script
const described: Plugin = {
  name: "demo-described",
  transformIndexHtml() {
    const meta = (attrs: Record<string, string>) => ({
      tag: "meta",
      attrs,
      injectTo: "head" as const,
    });
    return [
      {
        tag: "link",
        attrs: { rel: "canonical", href: homepage },
        injectTo: "head",
      },
      meta({ name: "description", content: SENTENCE }),
      meta({ property: "og:type", content: "website" }),
      meta({ property: "og:title", content: "SvelteKG" }),
      meta({ property: "og:description", content: SENTENCE }),
      meta({ property: "og:url", content: homepage }),
    ];
  },
};

// The demo page, the only folder that goes to GitHub Pages. Its addresses are relative: Pages has it under /sveltekg/
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  publicDir: false,
  define: {
    PACKAGE: JSON.stringify(`${name}@${version}`),
    REPOSITORY: JSON.stringify(repository.url.replace(/^git\+|\.git$/g, "")),
    SENTENCE: JSON.stringify(SENTENCE),
  },
  plugins: [
    highlight(),
    svelte({ configFile: "../../svelte.config.js" }),
    listener,
    described,
  ],
  build: {
    // The strict policy refuses a data: address, which Vite writes for a small file by default
    assetsInlineLimit: 0,
    outDir: join(import.meta.dirname, "..", "dist", "demo"),
    emptyOutDir: true,
  },
});
