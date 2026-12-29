// What `readLook` refuses, with an Error that says why: where using the rest would show more than was saved, or mean
// something else.
import { expect, test, vi, afterEach } from "vitest";
import { api, textOf, textWith, thrownBy } from "../../test/looks.ts";

afterEach(() => vi.restoreAllMocks());

// The message with which the text is refused
const refusal = (text: unknown): string => {
  const { readLook } = api();
  return thrownBy(() => readLook(text)).message;
};

test.each([
  ["nothing", undefined],
  ["null", null],
  ["a number", 5],
  ["a look that is parsed already", { version: 1 }],
  ["a list of texts", ['{"version":1}']],
  ["a text as an object", Object('{"version":1}') as unknown],
])("%s is no text", (_, given) => {
  expect(refusal(given)).toMatch(/text|string/i);
});

test.each([
  ["an empty text", ""],
  ["a text that ends too soon", '{"version":1'],
  ["an object of the language", "{version:1}"],
  ["a long text that is none", "nonsense ".repeat(1_000)],
])("%s is no JSON", (_, text) => {
  expect(refusal(text)).toMatch(/JSON/i);
});

test.each(["[]", '[{"version":1}]', "1", "null", "true", '"version"'])(
  "%s is no plain object",
  (text) => {
    expect(refusal(text)).toMatch(/object/i);
  },
);

test.each([
  ["no", "{}"],
  ["the number 2", '{"version":2}'],
  ["a later look", '{"version":2,"hidden":{"node":["organ"]}}'],
  ["the number 0", '{"version":0}'],
  ["1.5", '{"version":1.5}'],
  ["a text", '{"version":"1"}'],
  ["true", '{"version":true}'],
  ["null", '{"version":null}'],
  ["a list", '{"version":[1]}'],
])("with %s for its version it is refused", (_, text) => {
  expect(refusal(text)).toMatch(/version/i);
});

const LIMIT = 262_144;
// White space after a look is JSON still
const padded = (length: number, text = textOf({ labels: "off" })) =>
  text.padEnd(length, " ");

test.each([LIMIT - 1, LIMIT])("a text of %i units is read", (length) => {
  const { readLook } = api();
  expect(readLook(padded(length))).toEqual({
    look: { labels: "off" },
    issues: [],
  });
});

test("the units are those of UTF-16, not bytes", () => {
  const { readLook } = api();
  const word = "é".repeat(200_000);
  const text = textOf({ typeLabels: { node: { organ: word } } });
  expect(readLook(text).look).toEqual({
    typeLabels: { node: { organ: word } },
  });
});

test.each([
  ["a look", padded(LIMIT + 1)],
  ["no JSON", "{".repeat(LIMIT + 1)],
])("a text of one unit more, %s, is refused before it is parsed", (_, text) => {
  const { readLook } = api();
  const parse = vi.spyOn(JSON, "parse");
  const { message } = thrownBy(() => readLook(text));
  expect(parse).not.toHaveBeenCalled();
  expect(message).toMatch(/256|262.?144|long|large/i);
});

const rules = (count: number, rule: unknown = { by: "status", values: {} }) =>
  Array.from({ length: count }, () => rule);

test.each(["nodeRules", "edgeRules"])("49 and 50 %s are read", (list) => {
  const { readLook } = api();
  for (const count of [49, 50]) {
    const graphStyle = { [list]: rules(count) };
    expect(readLook(textOf({ graphStyle }))).toEqual({
      look: { graphStyle },
      issues: [],
    });
  }
});

test("50 rules for nodes and 50 for edges are read together", () => {
  const { readLook } = api();
  const graphStyle = { nodeRules: rules(50), edgeRules: rules(50) };
  expect(readLook(textOf({ graphStyle })).look).toEqual({ graphStyle });
});

test.each([
  ["nodeRules", "rules", undefined],
  ["edgeRules", "rules", undefined],
  ["nodeRules", "entries that are no rules", 5],
  ["edgeRules", "entries that are no rules", 5],
] as const)("51 %s of %s are refused", (list, _, rule) => {
  expect(refusal(textOf({ graphStyle: { [list]: rules(51, rule) } }))).toMatch(
    new RegExp(`${list} has more than 50 rules`),
  );
});

const styles = (count: number, from = 0) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`t${from + i}`, {}]),
  );

test("a thousand styles by name are read, of types and values together, and one more is refused: a legend has an entry for each", () => {
  const { readLook } = api();
  const look = (more: number) => ({
    graphStyle: {
      nodeTypes: styles(300),
      edgeTypes: styles(200),
      nodeRules: [{ by: "status", values: styles(250) }],
      edgeRules: [{ by: "status", values: styles(250 + more) }],
    },
  });
  expect(readLook(textOf(look(0)))).toEqual({ look: look(0), issues: [] });
  expect(refusal(textOf(look(1)))).toMatch(/1,?000/);
});

test("a hundred faults are told, and a text with more is refused", () => {
  const { readLook } = api();
  const faulty = (count: number) =>
    textOf({ layoutOptions: { hierarchyTypes: Array(count).fill({}) } });
  expect(readLook(faulty(100)).issues).toHaveLength(100);
  expect(refusal(faulty(101))).toMatch(/100/);
});

// What makes GraphView show nothing, as far as JSON can say it
const UNCLEAR: [string, string][] = [
  ["a text", '"organ"'],
  ["an empty text", '""'],
  ["a number", "1"],
  ["true", "true"],
  ["false", "false"],
  ["a list", '["organ"]'],
  ["node, a text", '{"node":"organ"}'],
  ["node, a number", '{"node":1}'],
  ["node, true", '{"node":true}'],
  ["node, false", '{"node":false}'],
  ["node, an object", '{"node":{"organ":true}}'],
  ["node, an empty object", '{"node":{}}'],
  ["edge, a text", '{"edge":"part_of"}'],
  ["node clear and edge not", '{"node":["organ"],"edge":"part_of"}'],
  ["an entry of the legend in node", '{"node":[{"type":"organ"}]}'],
  ["an object in edge after a type", '{"edge":["part_of",{}]}'],
  ["a key nodes", '{"nodes":["organ"]}'],
  ["a key beside node", '{"node":["organ"],"types":[]}'],
  ["a key constructor", '{"constructor":["organ"]}'],
  ["a key toString", '{"node":[],"toString":[]}'],
  ["a key __proto__", '{"__proto__":["organ"]}'],
  ["a key __proto__ beside node", '{"node":["organ"],"__proto__":{}}'],
];

test.each(UNCLEAR)(
  "hidden that is %s is refused, not left out",
  (_, hidden) => {
    expect(refusal(textWith(`"labels":"off","hidden":${hidden}`))).toMatch(
      /hidden/,
    );
  },
);

test.each([
  ["null", null],
  ["without lists", {}],
  ["with null for its lists", { node: null, edge: null }],
  ["with null in a list, for what has no type", { node: [null, "organ"] }],
])("hidden that is %s is no reason to refuse", (_, hidden) => {
  const { readLook } = api();
  const { look, issues } = readLook(textOf({ hidden, labels: "off" }));
  expect(issues).toEqual([]);
  expect(look.labels).toBe("off");
  // Missing and null hide nothing alike
  type Lists = { node?: unknown; edge?: unknown };
  const lists = (look.hidden ?? {}) as Lists;
  const given: Lists = hidden ?? {};
  expect(lists.node ?? null).toEqual(given.node ?? null);
  expect(lists.edge ?? null).toEqual(given.edge ?? null);
});

const BRACKETS = "[".repeat(LIMIT / 2) + "]".repeat(LIMIT / 2);
const nested = (depth: number) => "[".repeat(depth) + "]".repeat(depth);
const DEEP = 100_000;

test.each([
  ["256 kB of brackets", BRACKETS, /object/i],
  ["256 kB of braces", '{"a":'.repeat(52_000), /JSON/i],
  ["a deep version", `{"version":${nested(DEEP)}}`, /version/i],
  ["deep hidden", textWith(`"hidden":${nested(DEEP)}`), /hidden/],
  [
    "a deep hidden type",
    textWith(`"hidden":{"node":${nested(DEEP)}}`),
    /hidden/,
  ],
])("%s ends in the Error, and in time", (_, text, why) => {
  expect(text.length).toBeLessThanOrEqual(LIMIT);
  const from = performance.now();
  expect(refusal(text)).toMatch(why);
  // The requirement's own bound, far above what reading so little takes
  expect(performance.now() - from).toBeLessThan(1_000);
});
