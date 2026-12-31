// ESLint for the repository's scripts and Svelte components.
// This file stays JavaScript: ESLint would need a further dependency (jiti) to load a TypeScript config.
import js from "@eslint/js";
import compat from "eslint-plugin-compat";
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";
import vitest from "@vitest/eslint-plugin";
import playwright from "eslint-plugin-playwright";

// No inline configuration: a comment cannot switch a rule off.
const linterOptions = {
  noInlineConfig: true,
  reportUnusedDisableDirectives: "error",
};

// What the strict content-security policy refuses, or what would put raw HTML on the page: banned at the source, so
// the browser spec (site/browser/policy.spec.ts) is not the only thing that catches it.
const styleProps =
  "use an skg-... class, or set el.style properties from an $effect";
const sheet =
  "write the rules in the package's stylesheet (src/lib/styles.css, its classes start with skg)";
const asText =
  "set textContent, or write the value as text in markup ({value})";
const markupBans = [
  ["SvelteStyleDirective", `style: directive: ${styleProps}`],
  ["SvelteAttribute[key.name=/^style$/i]", `style attribute: ${styleProps}`],
  [
    "SvelteShorthandAttribute[key.name=/^style$/i]",
    `{style} shorthand: ${styleProps}`,
  ],
  ["SvelteStyleElement", `<style> block: ${sheet}`],
  [
    "SvelteElement[kind='html'][name.name=/^(style|link|script)$/i]",
    `style, link or script element: ${sheet}, and import code as a module`,
  ],
  ["SvelteMustacheTag[kind='raw']", `{@html}: ${asText}`],
].map(([selector, message]) => ({ selector, message }));
const scriptBans = [
  [
    "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^style$/i]",
    "setAttribute style: set el.style properties",
  ],
  [
    "CallExpression[callee.property.name='createElement'][arguments.0.value=/^(style|link|script)$/i]",
    `createElement of style, link or script: ${sheet}, and import code as a module`,
  ],
  [
    "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML|srcdoc|cssText)$/]",
    `assigning innerHTML, outerHTML, srcdoc or cssText: ${asText}; set el.style properties one by one`,
  ],
  [
    "CallExpression[callee.property.name='insertAdjacentHTML']",
    "insertAdjacentHTML: use insertAdjacentText or insertAdjacentElement",
  ],
  [
    "CallExpression[callee.property.name='createObjectURL']",
    "createObjectURL: the strict policy loads no blob: source; a worker is a file of the package",
  ],
].map(([selector, message]) => ({ selector, message }));
const shared = {
  // ESLint's documented default; library code is held to 5 below
  complexity: ["error", 20],
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-restricted-syntax": ["error", ...scriptBans],
};

const onlyBrowsers = [
  {
    name: "esm-env",
    importNames: ["BROWSER"],
    message:
      "it is true also on a server whose bundler takes the modules for browsers, as for a worker: ask typeof document",
  },
];
const noSigma = {
  regex: "^sigma(/|$)|^@sigma/|/sigma-parts\\.[jt]s$",
  allowTypeImports: true,
  message:
    "the drawing library outside sigma-parts.ts: it breaks a server render; load ./sigma-parts.js by a dynamic import",
};

export default [
  {
    ignores: [
      "tmp/**",
      "site/dist/**",
      "dist/**",
      "reports/**",
      ".stryker-tmp/**",
      // Checked where the package is installed (scripts/consumer.sh): here it is not
      "consumer/src/**",
      "test-results/**",
      ".svelte-kit/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.mjs", "**/*.js"],
    linterOptions,
    rules: shared,
  },
  {
    // The test site's plain scripts, served as they are: browser globals, listed by hand
    files: ["site/public/**/*.js"],
    languageOptions: {
      globals: { window: "writable", document: "readonly" },
    },
  },
  ...ts.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ["**/*.ts", "**/*.svelte"],
  })),
  {
    files: ["**/*.ts", "**/*.svelte"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: [".svelte"],
      },
    },
    linterOptions,
    rules: {
      complexity: shared.complexity,
      "no-eval": "error",
      "no-new-func": "error",
      // TypeScript checks undefined names itself; typescript-eslint advises turning this rule off.
      "no-undef": "off",
      "no-restricted-syntax": ["error", ...scriptBans],
    },
  },
  {
    // Library code (src/lib outside its test files) keeps cyclomatic complexity at 5 or less, a file at 300 lines
    // and a function at 50, blank lines and comments not counted; scripts, the test site and tests keep the 20
    // above and have no length limit.
    files: ["src/lib/**"],
    ignores: ["**/*.test.ts"],
    rules: {
      complexity: ["error", 5],
      "max-lines": [
        "error",
        { max: 300, skipBlankLines: true, skipComments: true },
      ],
      "max-lines-per-function": [
        "error",
        { max: 50, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  // The proof that an application's own types fit is svelte-check's. ESLint's parser reads what a generic component hands
  // to a callback as any
  {
    files: ["test/types/**"],
    rules: {
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
    },
  },
  // Sigma cannot be imported outside a browser: sigma-parts.ts alone imports it, and GraphView loads that module by a
  // dynamic import, which this rule does not read. A type import is erased.
  {
    files: ["src/**/*.ts", "src/**/*.svelte"],
    ignores: ["src/lib/sigma-parts.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: onlyBrowsers,
          patterns: [noSigma],
        },
      ],
    },
  },
  // What only boxes need is a file of its own. A module that it took from the rest would become one more, on every page
  // (src/lib/box/tools.ts)
  {
    files: ["box", "check", "lines", "sizer", "warnings"].map(
      (name) => `src/lib/box/${name}.ts`,
    ),
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          // Of the same rule the last block that has it holds
          paths: onlyBrowsers,
          patterns: [
            noSigma,
            {
              regex: "^\\.\\./|/tools\\.js$",
              allowTypeImports: true,
              message:
                "loaded for boxes alone: take it from the tools that it is handed (box/tools.ts)",
            },
          ],
        },
      ],
    },
  },
  // drawing.ts and what it hears make no decision: the unit tests cannot measure them (vitest.config.ts, coverage.exclude), so a branch
  // belongs in a module they do.
  {
    files: [
      "src/lib/drawing.ts",
      "src/lib/begin-sigma.ts",
      "src/lib/drawing-events.ts",
    ],
    rules: { complexity: ["error", 1] },
  },
  // Browser APIs above the support floor, in what runs in a browser: the library and the test site's page. The rule
  // knows only part of them. lintAllEsApis: without it the plugin skips the language's own built-ins; those it
  // does not know (Object.groupBy) are refused by the type check, whose lib stops at ES2023 (tsconfig.json).
  {
    ...compat.configs["flat/recommended"],
    files: [
      "src/**/*.ts",
      "src/**/*.svelte",
      "site/src/**",
      "site/public/**/*.js",
    ],
    settings: {
      lintAllEsApis: true,
      browsers: [
        "chrome >= 114",
        "edge >= 114",
        "firefox >= 128",
        "safari >= 17",
      ],
    },
  },
  // A test without an assertion, a skipped test or an expect without a matcher cannot fail, and a focused test
  // stops the others in its file from running. The rules are silent where no Vitest test is.
  {
    files: ["**/*.ts"],
    plugins: { vitest },
    rules: {
      "vitest/expect-expect": "error",
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      // test.todo runs nothing and passes: no runner reports it
      "vitest/warn-todo": "error",
      "vitest/valid-expect": "error",
      // A module mock replaces the module under test for the whole file, so the test proves the mock.
      "vitest/no-restricted-vi-methods": [
        "error",
        {
          mock: "vi.mock: pass the dependency in, or spy on a method with vi.spyOn",
          doMock:
            "vi.doMock: pass the dependency in, or spy on a method with vi.spyOn",
        },
      ],
    },
  },
  // To have a module arrive late, or not at all, only a module mock will do: nothing else reaches a dynamic import.
  // This one gives the module itself (importOriginal), so that no test proves a stand-in
  {
    files: ["test/held-layouts.ts"],
    rules: { "vitest/no-restricted-vi-methods": "off" },
  },
  // Playwright's own rules for the browser specs. Only site/browser/: the plugin knows test and expect by name, so
  // it would read Vitest files too.
  {
    files: ["site/browser/**/*.ts"],
    plugins: { playwright },
    rules: Object.fromEntries(
      [
        "expect-expect",
        "missing-playwright-await",
        "no-element-handle",
        "no-eval",
        "no-focused-test",
        "no-force-option",
        "no-networkidle",
        "no-page-pause",
        "no-skipped-test",
        "no-unsafe-references",
        "no-useless-await",
        "no-useless-not",
        "no-wait-for-navigation",
        "no-wait-for-selector",
        "no-wait-for-timeout",
        "prefer-to-have-count",
        "prefer-web-first-assertions",
        "valid-describe-callback",
        "valid-expect",
        "valid-expect-in-promise",
        "valid-title",
      ].map((rule) => [
        `playwright/${rule}`,
        // A skip, conditional or not, and a test.fixme (a skip by another name) are refused: no runner reports them
        rule === "no-skipped-test"
          ? ["error", { disallowFixme: true }]
          : "error",
      ]),
    ),
  },
  // After the TypeScript blocks: the Svelte parser reads components and .svelte.ts runes, TypeScript inside them.
  ...svelte.configs.recommended,
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: ts.parser } },
    linterOptions,
    rules: {
      // An HTML comment (<!-- eslint-disable -->) would switch rules off despite noInlineConfig.
      "svelte/comment-directive": "off",
      // svelte-check type-checks only a script with lang="ts", so every component has one
      "svelte/block-lang": [
        "error",
        { enforceScriptPresent: true, script: "ts" },
      ],
      "no-restricted-syntax": ["error", ...scriptBans, ...markupBans],
    },
  },
];
