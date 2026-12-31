// StrykerJS for the mutation run before a release, by hand on main's head, in Stryker's own sandbox copy. Without
// `--mutate` it takes every mutant of the library's code (CONTRIBUTING.md says when).
// It gates nothing; whoever runs it reads the report, and the release waits.
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: [
    "src/lib/**/*.ts",
    "src/lib/**/*.svelte",
    "!src/lib/**/*.test.ts",
    // As in vitest.config.ts: they need WebGL2, decide nothing, and are proved by the browser specs
    "!src/lib/drawing.ts",
    "!src/lib/begin-sigma.ts",
    "!src/lib/drawing-events.ts",
  ],
  vitest: { configFile: "vitest.mutation.config.ts" },
  reporters: ["json", "html", "clear-text"],
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  htmlReporter: { fileName: "reports/mutation/mutation.html" },
  coverageAnalysis: "perTest",
  // On top of 1.5 times a test's own time. A loaded machine is no detected mutant
  timeoutMS: 30000,
};
