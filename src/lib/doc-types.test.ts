// @vitest-environment node
// Every `svelte`, `js` and `ts` block of README.md and docs/guide.md passes the project's own type check, svelte-check,
// against the package's public types, found by the package's name. It does not see: what a stand-in
// (test/doc-stand-ins) types otherwise than the package it stands for; in a block without `lang="ts"`, what only an
// annotation would say, since an untyped parameter is `any` there; and what a fragment leaves out, which
// test/doc-fragments.ts declares.
import { execFile } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { BLOCKS, folder, ROOT, write } from "../../test/doc-blocks.ts";
import {
  aroundExample,
  KEYS,
  paneExample,
  pictureExample,
  pointedTable,
  styleExample,
} from "../../test/doc-fragments.ts";

const dir = folder("doc-types");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const WHOLE: Record<string, [lang: string, code: () => string]> = {
  [KEYS.pane]: ["svelte", paneExample],
  [KEYS.pointed]: ["svelte", pointedTable],
  [KEYS.wayOfAll]: ["ts", styleExample],
  [KEYS.around]: ["ts", aroundExample],
  [KEYS.picture]: ["ts", pictureExample],
};

const STAND_INS = Object.fromEntries(
  Object.entries({
    "@coding_doc/sveltedt": "sveltedt.ts",
    "@coding_doc/sveltedt/local": "sveltedt-local.svelte.ts",
    "@coding_doc/sveltedt/styles.css": "sveltedt.css",
    "@dagrejs/dagre": "dagre.ts",
    "@sveltejs/adapter-node": "adapter-node.ts",
    "@sveltejs/kit/vite": "kit-vite.ts",
  }).map(([name, file]) => [name, [`${ROOT}/test/doc-stand-ins/${file}`]]),
);

// A component that the types must refuse: without it, a check that looks at no file would pass
const WRONG = `<script>
  import { GraphView } from "@coding_doc/sveltekg";
</script>

<GraphView nodes={1} edges={[]} label="Wrong" />
`;

const TS = '<script lang="ts">';

const CODE = BLOCKS.filter(({ lang }) =>
  ["svelte", "js", "ts"].includes(lang),
).map(({ key, lang, code }, index) => {
  const [as, whole] = WHOLE[key] ?? [lang, () => code];
  const text = whole();
  const typed = as === "ts" || text.includes('<script lang="ts">');
  return { key, typed, file: `block-${index}.${as}`, text };
});

/** Writes the blocks of one kind and checks them; answers with what svelte-check has found */
async function found(typed: boolean): Promise<string> {
  const at = `${dir}/${typed ? "ts" : "js"}`;
  mkdirSync(at);
  for (const block of CODE)
    if (block.typed === typed) write(at, block.file, block.text);
  write(at, "Wrong.svelte", typed ? WRONG.replace("<script>", TS) : WRONG);
  // The package's own modules need these, and only files in the folder are looked at
  write(
    at,
    "deep.d.ts",
    `/// <reference path="${ROOT}/src/deep-imports.d.ts" />\n`,
  );
  const config = write(
    at,
    "tsconfig.json",
    JSON.stringify({
      extends: `${ROOT}/tsconfig.json`,
      compilerOptions: {
        paths: STAND_INS,
        ...(typed ? {} : { checkJs: true, noImplicitAny: false }),
      },
      include: ["./*"],
    }),
  );
  return new Promise((done) =>
    execFile(
      `${ROOT}/node_modules/.bin/svelte-check`,
      ["--tsconfig", config, "--config", `${ROOT}/svelte.config.js`].concat([
        "--output",
        "machine",
        "--fail-on-warnings",
      ]),
      (_, stdout, stderr) => done(stdout + stderr),
    ),
  );
}

let complaints: string[] = [];
beforeAll(async () => {
  const outputs = await Promise.all([found(true), found(false)]);
  for (const output of outputs) expect(output).toContain("COMPLETED");
  complaints = outputs
    .flatMap((output) => output.split("\n"))
    .filter((line) => / (ERROR|WARNING) "/.test(line));
}, 120_000);

const of = (file: string, typed: boolean) =>
  complaints.filter((line) =>
    line.includes(`/${typed ? "ts" : "js"}/${file}"`),
  );

test.each(CODE)(
  "$key passes svelte-check against the package's types",
  (block) => {
    expect(of(block.file, block.typed)).toEqual([]);
  },
);

test("the check refuses what the types do not allow, and finds nothing wrong elsewhere", () => {
  const wrong = [...of("Wrong.svelte", true), ...of("Wrong.svelte", false)];
  expect(of("Wrong.svelte", true)).not.toEqual([]);
  expect(of("Wrong.svelte", false)).not.toEqual([]);
  const blocks = CODE.flatMap((block) => of(block.file, block.typed));
  expect(
    complaints.filter((line) => ![...wrong, ...blocks].includes(line)),
  ).toEqual([]);
});
