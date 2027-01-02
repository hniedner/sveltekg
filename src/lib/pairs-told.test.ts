// A pair that cannot be used is told as a colour that cannot be used is, once, and the style under it counts.
import { afterEach, expect, test, vi } from "vitest";
import { DARK, LIGHT, pairGraph, type Props } from "../../test/pair-stage.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const AT = { a: { x: 0, y: 0 }, b: { x: 400, y: 300 } };
const NODES = [
  { id: "a", label: "Heart", type: "organ", status: "draft" },
  { id: "b", label: "Aorta" },
];
const PAIR = { light: "#1d4ed8", dark: "#93c5fd" };
const UNDER = "#112233";

async function told(graphStyle: object, props: Props = {}) {
  const ondataissue = vi.fn();
  const graph = await pairGraph(
    AT,
    {
      nodes: NODES,
      edges: [{ source: "a", target: "b" }],
      graphStyle: styleWith(graphStyle),
      ondataissue,
      ...props,
    },
    LIGHT,
  );
  const issues = () => ondataissue.mock.calls.map(([one]) => one as object);
  return { graph, issues };
}
const issue = (field: string, value: unknown, of?: unknown) => ({
  kind: "unusable-style",
  field,
  value,
  of,
});
const typed = (color: unknown) => ({
  node: { color: UNDER },
  nodeTypes: { organ: { color } },
});

// A guard for all but the last two: today no object is a colour
test.each([
  ["light alone", { light: "#123456" }],
  ["dark alone", { dark: "#123456" }],
  ["a light side that is no colour", { light: "red", dark: "#123456" }],
  ["a dark side that is no colour", { light: "#123456", dark: 5 }],
  ["a list", ["#123456", "#654321"]],
  ["a list with the names of a pair", Object.assign([], PAIR)],
  ["another object", { main: "#123456" }],
  ["an empty object", {}],
])(
  "%s is no pair: it is told once, and the colour under it is drawn",
  async (_, color) => {
    const { graph, issues } = await told(typed(color));
    for (const ground of [LIGHT, DARK, LIGHT]) {
      await graph.turn(ground);
      expect(graph.nodes("color").a).toBe(UNDER);
    }
    expect(issues()).toStrictEqual([issue("nodeTypes.organ.color", color)]);
  },
);

const broken = new Error("gone");
// What was told, without reading what stands there: that would throw again
const named = (all: object[]) =>
  all.map((one) => {
    const { field, value } = one as { field: string; value: unknown };
    return [field, value === broken ? "the error" : "something else"];
  });
const throwing = (side: "light" | "dark") =>
  Object.defineProperty({ ...PAIR }, side, {
    enumerable: true,
    get() {
      throw broken;
    },
  });

test.each(["light", "dark"] as const)(
  "a pair whose %s side throws when read is told with the error",
  async (side) => {
    const { graph, issues } = await told(typed(throwing(side)));
    await graph.turn(DARK);
    expect(graph.nodes("color").a).toBe(UNDER);
    expect(named(issues())).toEqual([["nodeTypes.organ.color", "the error"]]);
  },
);

test("under a pair that cannot be used the pair below it counts, on each ground", async () => {
  const half = { light: "#123456" };
  const { graph, issues } = await told({
    node: { color: PAIR },
    nodeTypes: { organ: { color: half } },
  });
  expect(graph.nodes("color").a).toBe(PAIR.light);
  await graph.turn(DARK);
  expect(graph.nodes("color").a).toBe(PAIR.dark);
  expect(issues()).toStrictEqual([issue("nodeTypes.organ.color", half)]);
});

test("a pair with more fields is one, and nothing is told of them", async () => {
  const { graph, issues } = await told(typed({ ...PAIR, contrast: "#000" }));
  expect(graph.nodes("color").a).toBe(PAIR.light);
  await graph.turn(DARK);
  expect(graph.nodes("color").a).toBe(PAIR.dark);
  expect(issues()).toEqual([]);
});

const HALF = { light: "#123456" };
const scale = (end: unknown) => ({
  node: { color: UNDER },
  nodeRules: [{ by: "label", domain: [0, 1], range: { color: [end, UNDER] } }],
});

// Guards: today no object is a colour
test.each([
  [
    "nodeRules 1: values.draft.color",
    HALF,
    {
      node: { color: UNDER },
      nodeRules: [{ by: "status", values: { draft: { color: HALF } } }],
    },
  ],
  ["nodeRules 1: range.color", [HALF, UNDER], scale(HALF)],
  ["size", PAIR, { node: { color: UNDER, size: PAIR } }],
  [
    "color",
    HALF,
    { node: { color: UNDER }, states: { node: { selected: { color: HALF } } } },
  ],
])("of %s it is told what stands there", async (field, value, graphStyle) => {
  const { graph, issues } = await told(graphStyle);
  await graph.turn(DARK);
  expect(issues()).toStrictEqual([issue(field, value)]);
  expect(graph.nodes("color").a).toBe(UNDER);
});

test("a part that throws in a pair of a rule is told with the rule's place", async () => {
  const { graph, issues } = await told({
    node: { color: UNDER },
    nodeRules: [
      { by: "status", values: { draft: { color: throwing("dark") } } },
    ],
  });
  expect(named(issues())).toEqual([
    ["nodeRules 1: values.draft.color", "the error"],
  ]);
  expect(graph.nodes("color").a).toBe(UNDER);
});

// A guard
test("a half pair that a callback answers is told with its node", async () => {
  const { graph, issues } = await told(
    { node: { color: UNDER } },
    {
      nodeStyle: ({ id }) =>
        id === "a" ? ({ color: HALF } as never) : undefined,
    },
  );
  expect(issues()).toStrictEqual([issue("color", HALF, NODES[0])]);
  expect(graph.nodes("color").a).toBe(UNDER);
});

test("each of several pairs that cannot be used is told, and a developer reads what stands in them", async () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const [one, other] = [{ light: "#111111" }, { light: "red", dark: "red" }];
  const dark = { dark: "#eeeeee" };
  const graphStyle = {
    nodeTypes: { organ: { color: one, borderColor: dark } },
    edge: { color: other },
  };
  const { issues } = await told(graphStyle);
  expect(issues()).toHaveLength(3);
  expect(issues()).toEqual(
    expect.arrayContaining([
      issue("nodeTypes.organ.color", one),
      issue("nodeTypes.organ.borderColor", dark),
      issue("color", other),
    ]),
  );
  await told(graphStyle, { ondataissue: undefined });
  expect(warned.mock.calls.map(([text]) => text as string).sort()).toEqual([
    'SvelteKG: the style\'s color cannot be the pair of light "red" and dark "red".',
    'SvelteKG: the style\'s nodeTypes.organ.borderColor cannot be the pair of light nothing and dark "#eeeeee".',
    'SvelteKG: the style\'s nodeTypes.organ.color cannot be the pair of light "#111111" and dark nothing.',
  ]);
});

test("a state's pair is read once, for both grounds", async () => {
  let reads = 0;
  const color = {
    dark: PAIR.dark,
    get light() {
      reads += 1;
      return PAIR.light;
    },
  };
  await told({ states: { node: { selected: { color } } } });
  expect(reads).toBe(1);
});
