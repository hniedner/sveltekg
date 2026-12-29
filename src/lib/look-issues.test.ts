// What `readLook` leaves out and tells, by its field, with its neighbours kept; what it keeps without a word; and names
// that mean something to the language.
import { expect, test } from "vitest";
import { api, textOf, textWith, type Look } from "../../test/looks.ts";

const read = (text: string) => api().readLook(text);

const BLACK = "#000000";
const kept = { color: BLACK };
const inStyle = (graphStyle: Look): Look => ({ graphStyle });

// What is given, the field that is told with its value, and the look that is left
const ISSUES: [string, Look, string, unknown, Look][] = [
  [
    "an unknown field",
    { selected: ["a"], labels: "off" },
    "selected",
    ["a"],
    { labels: "off" },
  ],
  [
    "ids in the middle",
    { layoutOptions: { center: ["a"], direction: "LR" } },
    "layoutOptions.center",
    ["a"],
    { layoutOptions: { direction: "LR" } },
  ],
  [
    "a layout of no such name",
    { layout: "spiral", labels: "off" },
    "layout",
    "spiral",
    { labels: "off" },
  ],
  [
    "a number for a layout",
    { layout: 1, labels: "off" },
    "layout",
    1,
    { labels: "off" },
  ],
  [
    "a text for the options",
    { layoutOptions: "LR", labels: "off" },
    "layoutOptions",
    "LR",
    { labels: "off" },
  ],
  [
    "an unknown direction",
    { layoutOptions: { direction: "up", hierarchyTypes: ["is_a"] } },
    "layoutOptions.direction",
    "up",
    { layoutOptions: { hierarchyTypes: ["is_a"] } },
  ],
  [
    "a number for the types that rank",
    { layoutOptions: { hierarchyTypes: 5, direction: "LR" } },
    "layoutOptions.hierarchyTypes",
    5,
    { layoutOptions: { direction: "LR" } },
  ],
  [
    "a way of labels that is none",
    { labels: "bold", controls: false },
    "labels",
    "bold",
    { controls: false },
  ],
  [
    "gestures that are none",
    { gestures: "page", controls: false },
    "gestures",
    "page",
    { controls: false },
  ],
  [
    "a text for controls",
    { controls: "no", draggable: false },
    "controls",
    "no",
    { draggable: false },
  ],
  [
    "a number for draggable",
    { draggable: 0, controls: false },
    "draggable",
    0,
    { controls: false },
  ],
  [
    "a list for the style",
    { graphStyle: [], labels: "off" },
    "graphStyle",
    [],
    { labels: "off" },
  ],
  [
    "an unknown field of the style",
    inStyle({ nodes: {}, node: kept }),
    "graphStyle.nodes",
    {},
    inStyle({ node: kept }),
  ],
  [
    "a colour that cannot be drawn",
    inStyle({
      nodeTypes: {
        organ: { color: "red", size: 4 },
        tissue: { color: BLACK },
      },
    }),
    "graphStyle.nodeTypes.organ.color",
    "red",
    inStyle({ nodeTypes: { organ: { size: 4 }, tissue: kept } }),
  ],
  [
    "a pair with a side that is none",
    inStyle({ node: { color: { light: BLACK, dark: "red" }, size: 4 } }),
    "graphStyle.node.color",
    { light: BLACK, dark: "red" },
    inStyle({ node: { size: 4 } }),
  ],
  [
    "a size of 0",
    inStyle({ node: { size: 0, borderWidth: 0 } }),
    "graphStyle.node.size",
    0,
    inStyle({ node: { borderWidth: 0 } }),
  ],
  [
    "a size over 200",
    inStyle({ node: { size: 201, borderWidth: 200 } }),
    "graphStyle.node.size",
    201,
    inStyle({ node: { borderWidth: 200 } }),
  ],
  [
    "a width over 50",
    inStyle({ edge: { width: 51, color: BLACK } }),
    "graphStyle.edge.width",
    51,
    inStyle({ edge: kept }),
  ],
  [
    "a field of a node in an edge's style",
    inStyle({ edgeTypes: { is_a: { shape: "square", line: "dashed" } } }),
    "graphStyle.edgeTypes.is_a.shape",
    "square",
    inStyle({ edgeTypes: { is_a: { line: "dashed" } } }),
  ],
  [
    "a number in place of a type's style",
    inStyle({ nodeTypes: { organ: 5, tissue: kept } }),
    "graphStyle.nodeTypes.organ",
    5,
    inStyle({ nodeTypes: { tissue: kept } }),
  ],
  [
    "an unknown field of the states",
    inStyle({ states: { nodes: 1, node: { muted: kept } } }),
    "graphStyle.states.nodes",
    1,
    inStyle({ states: { node: { muted: kept } } }),
  ],
  [
    "a state that is none",
    inStyle({
      states: { edge: { selected: kept, muted: kept } },
    }),
    "graphStyle.states.edge.selected",
    kept,
    inStyle({ states: { edge: { muted: kept } } }),
  ],
  [
    "a shape that is none under a state",
    inStyle({ states: { node: { hovered: { shape: "star", size: 4 } } } }),
    "graphStyle.states.node.hovered.shape",
    "star",
    inStyle({ states: { node: { hovered: { size: 4 } } } }),
  ],
  [
    "a field that the state of an edge does not change",
    inStyle({ states: { edge: { hovered: { curved: true, width: 4 } } } }),
    "graphStyle.states.edge.hovered.curved",
    true,
    inStyle({ states: { edge: { hovered: { width: 4 } } } }),
  ],
  [
    "an object for a list of rules",
    inStyle({ nodeRules: { by: "status" }, node: kept }),
    "graphStyle.nodeRules",
    { by: "status" },
    inStyle({ node: kept }),
  ],
  [
    "words that are no names",
    { typeLabels: { node: "Organ", edge: { is_a: "is a" } } },
    "typeLabels.node",
    "Organ",
    { typeLabels: { edge: { is_a: "is a" } } },
  ],
  [
    "a word that is an object",
    { typeLabels: { node: { organ: {}, tissue: "Tissue" } } },
    "typeLabels.node.organ",
    {},
    { typeLabels: { node: { tissue: "Tissue" } } },
  ],
  [
    "an unknown field of the words",
    { typeLabels: { nodes: {}, edge: { is_a: "is a" } } },
    "typeLabels.nodes",
    {},
    { typeLabels: { edge: { is_a: "is a" } } },
  ],
];

test.each(ISSUES)("%s is left out and told", (_, given, field, value, left) => {
  const { look, issues } = read(textOf(given));
  // Strictly: a field that is undefined would still go over one that stands before {...look}
  expect(look).toStrictEqual(left);
  expect(issues).toEqual([{ field, value }]);
});

test("each fault is told, and one does not take another part with it", () => {
  const { look, issues } = read(
    textOf({
      ...{ layout: "spiral", hidden: { node: ["organ"] }, labels: "bold" },
      graphStyle: { node: { color: "red", size: 4 }, edge: 5 },
    }),
  );
  expect(look).toEqual({
    hidden: { node: ["organ"] },
    graphStyle: { node: { size: 4 } },
  });
  expect(issues.map(({ field }) => field).sort()).toEqual([
    "graphStyle.edge",
    "graphStyle.node.color",
    "labels",
    "layout",
  ]);
});

test("a type that ranks which can be none is left out and told", () => {
  const { look, issues } = read(
    textOf({ layoutOptions: { hierarchyTypes: ["is_a", {}, 2] } }),
  );
  expect(look).toEqual({ layoutOptions: { hierarchyTypes: ["is_a", 2] } });
  expect(issues).toHaveLength(1);
  expect(issues[0].field).toBe("layoutOptions.hierarchyTypes[1]");
});

// The faulty rule stands second, and places are counted from 0
const FAULTY: [string, unknown, string][] = [
  ["a number", 5, ""],
  ["a rule with a column only", { by: "status" }, ""],
  [
    "a rule with values and a domain",
    { by: "status", values: {}, domain: [0, 1] },
    "",
  ],
  ["a rule without a column", { values: {} }, ".by"],
  ["a number for values", { by: "status", values: 5 }, ".values"],
  [
    "a domain of one number",
    { by: "rank", domain: [0], range: { color: [BLACK, BLACK] } },
    ".domain",
  ],
  ["an empty range", { by: "rank", domain: [0, 1], range: {} }, ".range"],
];

test.each(
  ["nodeRules", "edgeRules"].flatMap((list) =>
    FAULTY.map((fault) => [list, ...fault] as const),
  ),
)("%s: %s is left out and told", (list, _, faulty, end) => {
  const before = { by: "status", values: { draft: kept } };
  const after = { by: "kind", values: { x: kept } };
  const { look, issues } = read(
    textOf({ graphStyle: { [list]: [before, faulty, after] } }),
  );
  expect(look).toEqual({ graphStyle: { [list]: [before, after] } });
  expect(issues).toHaveLength(1);
  expect(issues[0].field).toBe(`graphStyle.${list}[1]${end}`);
});

const scale = { by: "rank", domain: [0, 1] };
const IN_RULES: [string, object, string, unknown, object][] = [
  [
    "an unknown field of a rule",
    { by: "status", values: {}, colour: 1 },
    "colour",
    1,
    { by: "status", values: {} },
  ],
  [
    "a colour under a value",
    { by: "status", values: { draft: { color: "red", size: 4 } } },
    "values.draft.color",
    "red",
    { by: "status", values: { draft: { size: 4 } } },
  ],
  [
    "a field that no style has, under a value",
    { by: "status", values: { draft: { colour: BLACK, size: 4 } } },
    "values.draft.colour",
    BLACK,
    { by: "status", values: { draft: { size: 4 } } },
  ],
  [
    "a shape in a range",
    { ...scale, range: { shape: ["circle", "square"], size: [1, 2] } },
    "range.shape",
    ["circle", "square"],
    { ...scale, range: { size: [1, 2] } },
  ],
  [
    "a colour in a range",
    { ...scale, range: { color: ["red", BLACK], size: [1, 2] } },
    "range.color",
    ["red", BLACK],
    { ...scale, range: { size: [1, 2] } },
  ],
];

test.each(IN_RULES)(
  "%s is left out and told, and the rest of the rule is kept",
  (_, rule, name, value, left) => {
    const { look, issues } = read(
      textOf({ graphStyle: { nodeRules: [rule] } }),
    );
    expect(look).toEqual({ graphStyle: { nodeRules: [left] } });
    expect(issues.map((issue) => issue.value)).toEqual([value]);
    expect(issues[0].field).toBe(`graphStyle.nodeRules[0].${name}`);
  },
);

test("types, values, columns and words that some data do not have are kept without a word", () => {
  const types = ["no such type", 7, 0, -1.5, true, false, null, "7", ""];
  const given = {
    ...{ layoutOptions: { hierarchyTypes: types } },
    hidden: { node: types, edge: types },
    typeLabels: { node: { nobody: "Nobody" }, edge: { "7": "seven" } },
    graphStyle: {
      nodeTypes: { nobody: kept },
      nodeRules: [
        { by: "absent", label: "Absent", values: { "": kept, "0": kept } },
        { by: "toString", values: {} },
      ],
      edgeRules: [{ by: "absent", domain: [5, -5], range: { width: [1, 50] } }],
    },
  };
  expect(read(textOf(given))).toEqual({ look: given, issues: [] });
});

test("null is as if it were not there, but for a type or a value: that stands in the legend, without a style", () => {
  const given = {
    ...{ layout: null, labels: null, controls: null, typeLabels: null },
    graphStyle: {
      node: { color: null, size: 4 },
      nodeTypes: { organ: null },
      nodeRules: [{ by: "status", label: null, values: { draft: null } }],
    },
  };
  const left = {
    graphStyle: {
      node: { size: 4 },
      nodeTypes: { organ: {} },
      nodeRules: [{ by: "status", values: { draft: {} } }],
    },
  };
  expect(read(textOf(given))).toEqual({ look: left, issues: [] });
  const { writeLook } = api();
  expect(writeLook(given)).toContain('"draft":null');
});

test("one text for the types that rank is kept", () => {
  const given = { layoutOptions: { hierarchyTypes: "is_a" } };
  expect(read(textOf(given))).toEqual({ look: given, issues: [] });
});

test("a scale of which nothing is left is told", () => {
  const rule = { ...scale, range: { size: null } };
  expect(read(textOf({ graphStyle: { nodeRules: [rule] } }))).toEqual({
    look: { graphStyle: { nodeRules: [] } },
    issues: [{ field: "graphStyle.nodeRules[0].range", value: {} }],
  });
});

test("an unknown field in a pair of a range is left out and told, as in any pair", () => {
  const pair = { light: BLACK, dark: BLACK };
  const range = (more: object) => ({
    ...scale,
    range: { color: [BLACK, { ...pair, ...more }] },
  });
  const { look, issues } = read(
    textOf({ graphStyle: { nodeRules: [range({ x: 1 })] } }),
  );
  expect(look).toEqual({ graphStyle: { nodeRules: [range({})] } });
  expect(issues).toEqual([
    { field: "graphStyle.nodeRules[0].range.color[1].x", value: 1 },
  ]);
});

test("a number without an end is no type that ranks", () => {
  const { look, issues } = read(
    textWith('"layoutOptions":{"hierarchyTypes":["is_a",1e999]}'),
  );
  expect(look).toEqual({ layoutOptions: { hierarchyTypes: ["is_a"] } });
  expect(issues).toHaveLength(1);
});

test("a scale whose only field cannot be used is told once, by that field", () => {
  const rule = { ...scale, range: { color: ["red", BLACK] } };
  const { look, issues } = read(textOf({ graphStyle: { nodeRules: [rule] } }));
  expect(look).toEqual({ graphStyle: { nodeRules: [] } });
  expect(issues.map(({ field }) => field)).toEqual([
    "graphStyle.nodeRules[0].range.color",
  ]);
});

test("a rule with null for values beside a domain is refused, as GraphView refuses it", () => {
  const rule = { ...scale, values: null, range: { size: [1, 2] } };
  const { look, issues } = read(textOf({ graphStyle: { nodeRules: [rule] } }));
  expect(look).toEqual({ graphStyle: { nodeRules: [] } });
  expect(issues).toEqual([{ field: "graphStyle.nodeRules[0]", value: rule }]);
});

test("a list with a text ranks as that text, a list in a list and an empty text rank nothing", () => {
  const { look, issues } = read(
    textOf({ layoutOptions: { hierarchyTypes: [["is_a"], [["is_a"]]] } }),
  );
  expect(look).toEqual({ layoutOptions: { hierarchyTypes: [["is_a"]] } });
  expect(issues.map(({ field }) => field)).toEqual([
    "layoutOptions.hierarchyTypes[1]",
  ]);
  expect(read(textOf({ layoutOptions: { hierarchyTypes: "" } }))).toEqual({
    look: { layoutOptions: {} },
    issues: [{ field: "layoutOptions.hierarchyTypes", value: "" }],
  });
});

test("a number is a word for a type", () => {
  const given = { typeLabels: { node: { a: 7 } } };
  expect(read(textOf(given))).toEqual({ look: given, issues: [] });
});

const NAMES = ["__proto__", "constructor", "toString"];

// Written by hand where a name is a field: in an object of the language `__proto__` would be no field
const entries = (value: string) =>
  `{${NAMES.map((name) => `"${name}":${value}`).join(",")}}`;
const list = JSON.stringify(NAMES);

const FREE: [string, string][] = [
  [
    "types of styles",
    `"graphStyle":{"nodeTypes":${entries('{"size":4}')},"edgeTypes":${entries('{"width":4}')}}`,
  ],
  [
    "values of a rule",
    `"graphStyle":{"nodeRules":[{"by":"status","values":${entries('{"size":4}')}}]}`,
  ],
  [
    "columns of rules",
    `"graphStyle":{"edgeRules":[${NAMES.map((name) => `{"by":"${name}","label":"${name}","values":{}}`).join(",")}]}`,
  ],
  [
    "types with words",
    `"typeLabels":{"node":${entries('"x"')},"edge":${entries('"__proto__"')}}`,
  ],
  ["hidden types", `"hidden":{"node":${list},"edge":${list}}`],
  ["types that rank", `"layoutOptions":{"hierarchyTypes":${list}}`],
];

// Every object in it is a plain one, or has no prototype at all
function expectPlain(value: unknown): void {
  if (typeof value !== "object" || value === null) return;
  if (!Array.isArray(value))
    expect([Object.prototype, null]).toContain(Object.getPrototypeOf(value));
  Object.values(value).forEach(expectPlain);
}
// What the language's own object has, to see that nothing is added or changed
const ownOfObjects = () => [
  Object.getOwnPropertyNames(Object.prototype),
  Object.keys(Object),
];

test.each(FREE)(
  "%s named as __proto__, constructor and toString are kept as entries of their own",
  (_, fields) => {
    const { writeLook, readLook } = api();
    const before = ownOfObjects();
    const { look, issues } = readLook(textWith(fields));
    expect(issues).toEqual([]);
    // As text, where `__proto__` shows only if it is an entry of its own
    expect(JSON.stringify(look)).toBe(
      JSON.stringify(JSON.parse(`{${fields}}`)),
    );
    expectPlain(look);
    expect(ownOfObjects()).toEqual(before);
    expect(writeLook(look)).toBe(textWith(fields));
  },
);

const AS_FIELDS: [string, string, string][] = [
  ["of a look", "", ""],
  ["of the style", '"graphStyle":', "graphStyle."],
  ["of a style of nodes", '"graphStyle":{"node":', "graphStyle.node."],
  ["of the options", '"layoutOptions":', "layoutOptions."],
  ["of the words", '"typeLabels":', "typeLabels."],
];

test.each(
  AS_FIELDS.flatMap((place) => NAMES.map((name) => [name, ...place] as const)),
)(
  "%s as a field %s is unknown: it is told, and changes nothing",
  (name, _, opening, path) => {
    const { readLook } = api();
    const before = ownOfObjects();
    const closing = "}".repeat(opening.split("{").length - 1);
    const field = `"${name}":{"hidden":1,"color":"#000000"}`;
    const inside = opening.endsWith(":")
      ? `${opening}{${field}}${closing}`
      : field;
    const { look, issues } = readLook(textWith(`"controls":false,${inside}`));
    expect(issues).toEqual([
      { field: `${path}${name}`, value: { hidden: 1, color: "#000000" } },
    ]);
    expect(look.controls).toBe(false);
    expect("hidden" in look).toBe(false);
    expect(JSON.stringify(look)).not.toContain(`"${name}"`);
    expectPlain(look);
    expect(ownOfObjects()).toEqual(before);
  },
);

test("a deep value in a field is left out and told, not a stack overflow", () => {
  const deep = "[".repeat(100_000) + "]".repeat(100_000);
  const { look, issues } = read(
    textWith(`"controls":false,"graphStyle":{"node":{"color":${deep}}}`),
  );
  expect(look.controls).toBe(false);
  expect(issues.map(({ field }) => field)).toEqual(["graphStyle.node.color"]);
});
