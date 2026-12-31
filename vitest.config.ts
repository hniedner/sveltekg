import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

const standIns = `${import.meta.dirname}/test/doc-stand-ins`;

export default defineConfig({
  plugins: [svelte()],
  // Svelte resolves to its client build under jsdom, not its server build. The aliases are what the documents' examples
  // import and this package does not depend on (src/lib/doc-examples.test.ts): a longer name before its start
  resolve: {
    conditions: ["browser"],
    alias: Object.fromEntries(
      Object.entries({
        "@coding_doc/sveltedt/styles.css": "sveltedt.css",
        "@coding_doc/sveltedt/local": "sveltedt-local.svelte.ts",
        "@coding_doc/sveltedt": "sveltedt.ts",
        "@dagrejs/dagre": "dagre.ts",
        "@sveltejs/adapter-node": "adapter-node.ts",
        "@sveltejs/kit/vite": "kit-vite.ts",
      }).map(([name, file]) => [name, `${standIns}/${file}`]),
    ),
  },
  test: {
    environment: "jsdom",
    // Through Vite, so that a test can spy on sigma's class and put a fake in its place (test/real-drawing.ts)
    server: { deps: { inline: ["sigma"] } },
    include: ["src/**/*.test.ts", "site/**/*.test.ts"],
    setupFiles: ["./test/vitest-setup.ts"],
    // A test without an assertion fails
    expect: { requireAssertions: true },
    // The run fails below 95 % of src/'s lines; a file no test imports counts at 0 %
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,svelte}"],
      // The one module that needs WebGL2, which jsdom has not: the browser specs prove it (site/browser/graph.spec.ts),
      // and ESLint refuses a branch in it (eslint.config.mjs)
      exclude: [
        "src/lib/drawing.ts",
        "src/lib/begin-sigma.ts",
        "src/lib/drawing-events.ts",
      ],
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "reports/test/coverage",
      thresholds: { lines: 95 },
    },
  },
});
