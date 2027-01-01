// @vitest-environment node
// What an application's build does to sigma's shader programs, which its files carry as JavaScript strings: their
// comments and indents go, and nothing else changes. The files are read with TypeScript's parser, not with a pattern.
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, test } from "vitest";
import { shortShaders } from "./vite.ts";

const DIST = `${import.meta.dirname}/../../node_modules/sigma/dist`;
const FILES = readdirSync(DIST).filter((name) => name.endsWith(".esm.js"));
const FACTORY = FILES.find((name) => name.startsWith("factory-"))!;
const ID = "/app/node_modules/sigma/dist/sigma.esm.js";

const plugin = shortShaders();
const transform = (code: string, id = ID) => plugin.transform.handler(code, id);
const shortened = (code: string) => transform(code)?.code ?? code;
const read = (name: string) => readFileSync(`${DIST}/${name}`, "utf8");

type Literal = { raw: string; value: string; css: boolean };

// The string literals of a module, and the module with each of them taken out
function parts(code: string) {
  const source = ts.createSourceFile(
    "m.js",
    code,
    ts.ScriptTarget.Latest,
    true,
  );
  const literals: Literal[] = [];
  const between: string[] = [];
  let end = 0;
  const visit = (node: ts.Node): void => {
    if (!ts.isStringLiteral(node)) return ts.forEachChild(node, visit);
    const start = node.getStart(source);
    const css = code.slice(0, start).endsWith("/*css*/");
    literals.push({ raw: node.getText(source), value: node.text, css });
    between.push(code.slice(end, start));
    end = node.end;
  };
  visit(source);
  return { literals, outside: [...between, code.slice(end)] };
}

// A blank at an end of a string parts it from the piece that `.concat` joins to it: how many there are says nothing
const atStart = (line: string) => line.trimEnd().replace(/^\s+/, " ");
const uncommented = (line: string) => line.replace(/\/\/.*/, "");

// What a program says: its lines without comments and outer blanks. A comment that the string does not end goes on into
// the next piece, so its `//` counts
function said(value: string) {
  const lines = value.split("\n");
  if (lines.length === 1) return [value];
  const first = atStart(uncommented(lines[0]));
  const middle = lines.slice(1, -1).map((line) => uncommented(line).trim());
  const last = lines
    .at(-1)!
    .replace(/\/\/.*/, "//")
    .trimStart();
  return [first, ...middle.filter(Boolean), last.replace(/\s+$/, " ")];
}

const programs = (code: string) =>
  parts(code).literals.filter((one) => !one.css && one.value.includes("\n"));
const wholeComments = (code: string) =>
  programs(code).flatMap(({ value }) =>
    value
      .split("\n")
      .slice(0, -1)
      .filter((line) => line.includes("//")),
  );

const SIGMA = [
  ID,
  `/app/node_modules/sigma/dist/${FACTORY}`,
  "/app/node_modules/.pnpm/sigma@4.1.4_graphology-types@0.24.8/node_modules/sigma/dist/sigma.esm.js",
  "C:\\app\\node_modules\\sigma\\dist\\sigma.esm.js",
  `${ID}?v=1a2b3c4d`,
];
const OTHERS = [
  "/app/node_modules/@sigma/node-image/dist/sigma-node-image.esm.js",
  "/app/node_modules/my-sigma/dist/my-sigma.esm.js",
  "/app/node_modules/sigma-extra/dist/index.esm.js",
  "/app/node_modules/@other/sigma/dist/sigma.esm.js",
  "/app/src/sigma/shaders.esm.js",
  "/app/src/sigma/dist/sigma.esm.js",
];
const PROGRAM = 'var P = "\\nfloat a; // one\\n  float b;\\n";';

describe("which files are shortened", () => {
  test("it is a plugin of an application's build alone", () => {
    expect(plugin.name).toMatch(/\S/);
    expect(plugin.apply).toBe("build");
  });

  test.each(SIGMA)("sigma's %s is", (id) => {
    expect(plugin.transform.filter.id.test(id)).toBe(true);
    expect(transform(PROGRAM, id)?.code).not.toContain("// one");
  });

  test.each(OTHERS)("%s is not", (id) => {
    expect(plugin.transform.filter.id.test(id)).toBe(false);
    expect(transform(PROGRAM, id)).toBeUndefined();
  });

  test("without a filter, as older Vite calls it, it answers undefined for what it does not change", () => {
    expect(transform(PROGRAM, "/app/src/main.js")).toBeUndefined();
    expect(transform('var a = "one"; // "two"\n', ID)).toBeUndefined();
    expect(transform('var P = "\\nfloat a;\\n";', ID)).toBeUndefined();
    expect(transform(PROGRAM, ID)).toMatchObject({ map: null });
  });
});

describe("sigma's own files", () => {
  test.each(FILES)("%s keeps its code and what its programs say", (name) => {
    const before = parts(read(name));
    const result = transform(read(name), `${DIST}/${name}`);
    const after = parts(result?.code ?? read(name));
    expect(result?.code).not.toBe(read(name));
    expect(after.outside).toEqual(before.outside);
    expect(after.literals.map((one) => said(one.value))).toEqual(
      before.literals.map((one) => said(one.value)),
    );
  });

  test.each(FILES)("%s keeps its CSS and its one-line strings", (name) => {
    const kept = (code: string) =>
      parts(code)
        .literals.filter((one) => one.css || !one.value.includes("\n"))
        .map((one) => one.raw);
    expect(kept(shortened(read(name)))).toEqual(kept(read(name)));
  });

  test("the programs have preprocessor lines and CSS is there, for the above to prove something", () => {
    const lines = programs(read(FACTORY)).flatMap((one) =>
      one.value.split("\n"),
    );
    for (const start of ["#version", "#ifdef", "#endif"])
      expect(lines.some((line) => line.trim().startsWith(start))).toBe(true);
    expect(parts(read("sigma.esm.js")).literals.some((one) => one.css)).toBe(
      true,
    );
  });

  test("no whole comment is left in the programs, and their file is a tenth smaller", () => {
    const code = read(FACTORY);
    expect(wholeComments(code).length).toBeGreaterThan(0);
    expect(wholeComments(shortened(code))).toEqual([]);
    expect(shortened(code).length).toBeLessThanOrEqual(code.length * 0.9);
  });
});

describe("a program in pieces and in quotes", () => {
  const values = (code: string) =>
    parts(shortened(code)).literals.map((one) => said(one.value));

  test("a comment with quotes in it goes whole", () => {
    const code =
      'var P = "\\nfloat a; // the \\"over\\" mode\\nfloat b; // \\"over\\"\\n";';
    expect(shortened(code)).not.toMatch(/over|mode|\/\//);
    expect(values(code)).toEqual([["", "float a;", "float b;", ""]]);
  });

  test("a comment that goes on into the next piece stays a comment, and the code beside it stays", () => {
    const code =
      'var P = "\\n  // Layer ".concat(i, ": ").concat(name, "\\n  return ").concat(x, " + 1.0; // sum\\n"); // js\n';
    expect(parts(shortened(code)).outside).toEqual(parts(code).outside);
    expect(values(code)).toEqual([
      ["", "//"],
      [": "],
      ["", "return "],
      [" + 1.0;", ""],
    ]);
  });

  test("strings that are no programs stay as they are", () => {
    const code = [
      'var url = "http://www.w3.org/2000/svg";',
      'var note = "  // no line break  ";',
      'var css = /*css*/".a {\\n  background: url(//host/x.png);\\n}\\n";',
    ].join("\n");
    expect(shortened(`${code}\n${PROGRAM}`)).toContain(code);
  });
});
