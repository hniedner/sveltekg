// ESLint for the repository's scripts and Svelte components.
// This file stays JavaScript: ESLint would need a further dependency (jiti) to load a TypeScript config.
import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";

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
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-restricted-syntax": ["error", ...scriptBans],
};

export default [
  {
    ignores: [
      "tmp/**",
      "site/dist/**",
      "dist/**",
      "reports/**",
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
      "no-eval": "error",
      "no-new-func": "error",
      // TypeScript checks undefined names itself; typescript-eslint advises turning this rule off.
      "no-undef": "off",
      "no-restricted-syntax": ["error", ...scriptBans],
    },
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
