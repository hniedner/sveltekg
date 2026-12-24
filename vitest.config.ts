import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  // Svelte resolves to its client build under jsdom, not its server build
  resolve: { conditions: ["browser"] },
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
      exclude: ["src/lib/drawing.ts", "src/lib/drawing-events.ts"],
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "reports/test/coverage",
      thresholds: { lines: 95 },
    },
  },
});
