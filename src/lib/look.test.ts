// A look as text: what `writeLook` writes, `readLook` reads back the same, and nothing is lost on the way without an error.
import { expect, test } from "vitest";
import { asState } from "../../test/look-state.svelte.ts";
import { api, madeUpLook, thrownBy, type Look } from "../../test/looks.ts";
import type { GraphLook, GraphViewProps } from "./index.ts";
import { UNCLEAR } from "../../test/unclear-hidden.ts";

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test.each([
  ["as they are", (look: Look) => look],
  ["out of Svelte's state", (look: Look) => asState(look)],
])(
  "made-up looks %s are read as they were written, and written again as the same text",
  (_, held) => {
    const { writeLook, readLook } = api();
    for (const seed of SEEDS) {
      const text = writeLook(held(madeUpLook(seed)));
      const { look, issues } = readLook(text);
      expect(issues, `seed ${seed}`).toEqual([]);
      expect(look, `seed ${seed}`).toStrictEqual(madeUpLook(seed));
      expect(writeLook(look), `seed ${seed}`).toBe(text);
    }
  },
);

test("the text is JSON of the fields of the look and version 1", () => {
  const { writeLook } = api();
  for (const seed of SEEDS.slice(0, 20))
    expect(JSON.parse(writeLook(madeUpLook(seed))), `seed ${seed}`).toEqual({
      version: 1,
      ...madeUpLook(seed),
    });
});

test("a look without fields is read without fields, and without a version", () => {
  const { writeLook, readLook } = api();
  expect(readLook(writeLook({}))).toEqual({ look: {}, issues: [] });
});

test("a field that is undefined is as if it were not there", () => {
  const { writeLook } = api();
  const node = { size: 3, color: undefined };
  const given = {
    ...{ hidden: undefined, layoutOptions: { center: undefined } },
    graphStyle: { node, edge: undefined },
  };
  expect(writeLook(given)).toBe(
    writeLook({ layoutOptions: {}, graphStyle: { node: { size: 3 } } }),
  );
});

test("a look with the buttons below the drawing is written and read back", () => {
  const { writeLook, readLook } = api();
  const look = { controls: "below" };
  expect(readLook(writeLook(look))).toEqual({ look, issues: [] });
});

const rules = (count: number) =>
  Array.from({ length: count }, () => ({ by: "status", values: {} }));

const LOST: [string, Look][] = [
  ["a layout of the application's own", { layout: () => new Map() }],
  ["a layout of no such name", { layout: "spiral" }],
  ["ids in the middle", { layoutOptions: { center: ["a"] } }],
  [
    "a Set of hidden types, which shows nothing less to GraphView",
    { hidden: { node: new Set(["organ"]) } },
  ],
  [
    "a Set of types that rank",
    { layoutOptions: { hierarchyTypes: new Set(["is_a"]) } },
  ],
  [
    "a Map for values",
    { graphStyle: { nodeRules: [{ by: "status", values: new Map() }] } },
  ],
  ["a size that is NaN", { graphStyle: { node: { size: NaN } } }],
  [
    "a domain that has no end",
    {
      graphStyle: {
        nodeRules: [
          { by: "rank", domain: [0, Infinity], range: { size: [1, 2] } },
        ],
      },
    },
  ],
  [
    "nothing in the types that rank, which would be a type",
    { layoutOptions: { hierarchyTypes: [undefined, "is_a"] } },
  ],
  [
    "a list with a hole",
    { layoutOptions: { hierarchyTypes: Object.assign(Array(2), ["is_a"]) } },
  ],
  [
    "what is hidden in a field that is not listed",
    { hidden: Object.defineProperty({}, "node", { value: ["organ"] }) },
  ],
  ["a hidden type that is NaN", { hidden: { node: [NaN] } }],
  ["a hidden type that is a BigInt", { hidden: { node: [1n] } }],
  ["a date for a hidden type", { hidden: { node: [new Date(0)] } }],
  ["a word that is a function", { typeLabels: { node: { a: () => "A" } } }],
  ["a field that no look has", { selected: ["a"] }],
  [
    "a field that no style has",
    { graphStyle: { node: { colour: "#000000" } } },
  ],
  ["a colour that cannot be drawn", { graphStyle: { node: { color: "red" } } }],
  ["a version of its own", { version: 2 }],
  ["51 rules for nodes", { graphStyle: { nodeRules: rules(51) } }],
  ["51 rules for edges", { graphStyle: { edgeRules: rules(51) } }],
  [
    "a text over 256 kB",
    { typeLabels: { node: { organ: "x".repeat(262_144) } } },
  ],
];

test.each(LOST)("%s is not written: it would be lost or changed", (_, look) => {
  const { writeLook } = api();
  expect(thrownBy(() => writeLook(look))).toBeInstanceOf(Error);
});

test.each(["nodeRules", "edgeRules"])("50 %s are written", (list) => {
  const { writeLook, readLook } = api();
  const graphStyle = { [list]: rules(50) };
  expect(readLook(writeLook({ graphStyle })).look).toEqual({ graphStyle });
});

// Also `{ edges: undefined }`, which GraphView refuses
test.each(UNCLEAR)("hidden that is %s is not written", (_, make) => {
  const { writeLook } = api();
  const { hidden } = make();
  // What the application's own code throws may come as it is: it has no words of ours
  expect(() => writeLook({ hidden, labels: "off" })).toThrow(Error);
});

test.each([
  ["a word", { typeLabels: { node: { a: () => "A" } } }, "typeLabels.node.a"],
  [
    "nothing in a list",
    { layoutOptions: { hierarchyTypes: ["is_a", undefined] } },
    "layoutOptions.hierarchyTypes[1]",
  ],
  [
    "a rule that is none",
    { graphStyle: { nodeRules: [{ by: "status" }, ...rules(1)] } },
    "graphStyle.nodeRules[0]",
  ],
  ["no look", null, "it"],
  ["a text", "look", "it"],
])("of %s the message names the place", (_, look, place) => {
  const { writeLook } = api();
  expect(thrownBy(() => writeLook(look)).message).toBe(
    `This look cannot be written: ${place} would be lost`,
  );
});

test("the message is short, however long the names are", () => {
  const long = "x".repeat(1_000);
  const values = { [long]: { [long]: 1 } };
  const { writeLook } = api();
  const { message } = thrownBy(() =>
    writeLook({ graphStyle: { nodeRules: [{ by: "status", values }] } }),
  );
  expect(message.length).toBeLessThan(300);
});

test("objects without a prototype are plain ones", () => {
  const { writeLook, readLook } = api();
  const bare = (fields: object) =>
    Object.assign(Object.create(null) as object, fields);
  const look = bare({
    graphStyle: bare({ node: bare({ size: 4 }) }),
    hidden: bare({ node: ["organ"] }),
  });
  expect(readLook(writeLook(look)).look).toEqual({
    graphStyle: { node: { size: 4 } },
    hidden: { node: ["organ"] },
  });
});

test("the message names the place as an issue does", () => {
  const rule = { by: "rank", domain: [0, 1], range: { size: new Set([1]) } };
  const { writeLook } = api();
  const values = { draft: { size: NaN } };
  const nodeRules = [{ by: "status", values }, rule];
  expect(() => writeLook({ graphStyle: { nodeRules } })).toThrow(
    /graphStyle\.nodeRules\[(0\]\.values\.draft\.size|1\])/,
  );
});

test("a look has the names of the props of GraphView, and a type of its own", () => {
  const look: GraphLook = {
    ...{ layout: "hierarchy", layoutOptions: { hierarchyTypes: ["is_a"] } },
    graphStyle: { edgeTypes: { excludes: { line: "dashed" } } },
  };
  // Checked by the compiler
  const props: Partial<GraphViewProps> = { ...look };
  // Ids belong to the data
  type HasCenter = "center" extends keyof NonNullable<
    GraphLook["layoutOptions"]
  >
    ? true
    : false;
  const hasCenter: HasCenter = false;
  const other = { layoutOptions: { center: ["a"] } } as GraphLook;
  expect(props).toEqual(look);
  expect(hasCenter).toBe(false);
  expect(() => api().writeLook(other)).toThrow(/layoutOptions\.center/);
});
