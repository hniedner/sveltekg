// Rules by column: which value of a record a rule reads, and what style it makes of it. What is told of faulty rules
// is rules-told.test.ts, what is seen of them rules-seen.test.ts.
import { expect, test } from "vitest";
import { channels, styleWith } from "../../test/rules-stage.ts";
import { usableData } from "./data.ts";
import type { GraphEdge, GraphNode } from "./index.ts";
import { resolveStyles } from "./style.ts";

const [BASE, HIT, CONTROL] = ["#111111", "#222222", "#333333"];
const ENDS = [{ id: "a" }, { id: "b" }, { id: "hit" }, { id: "control" }];

function stylesOf(nodes: object[], edges: object[], rules: object) {
  const base = { node: { color: BASE, size: 9 }, edge: { color: BASE } };
  return resolveStyles(usableData(nodes as GraphNode[], edges as GraphEdge[]), {
    graphStyle: styleWith({ ...base, ...rules }),
  });
}

const own = (key: string, style: object) => Object.fromEntries([[key, style]]);
const byValue = (by: string, key: string) => ({
  by,
  values: { ...own(key, { color: HIT }), control: { color: CONTROL } },
});

// The colours of the record that is asked about and of one that the rule fits for certain
function nodeColors(probe: object, by: string, key = "hit") {
  // The later entry wins: by "id" the control's id is the value
  const control = Object.fromEntries([
    ["id", "z"],
    [by, "control"],
  ]);
  const { nodes, issues } = stylesOf([probe, control], [], {
    nodeRules: [byValue(by, key)],
  });
  return { colors: nodes.map(({ color }) => color), issues };
}

class Reactive {
  #value;
  constructor(value: unknown) {
    this.#value = value;
  }
  get id() {
    return "p";
  }
  get status() {
    return this.#value;
  }
}
const throwing = (more: object, field = "status") =>
  Object.defineProperty({ id: "p", ...more }, field, {
    enumerable: true,
    get() {
      throw new Error("gone");
    },
  });
const p = (more: object) => ({ id: "p", ...more });
const inData = { data: { status: "hit" } };

test.each<[string, object, boolean, string?]>([
  ["a field of the record", p({ status: "hit" }), true],
  ["a field of its data", p(inData), true],
  [
    "the record's before the data's",
    p({ status: "hit", data: { status: "control" } }),
    true,
  ],
  [
    "the data's where the record's is null",
    p({ status: null, ...inData }),
    true,
  ],
  [
    "the data's where the record's is an object",
    p({ status: {}, ...inData }),
    true,
  ],
  ["the data's where the record's is NaN", p({ status: NaN, ...inData }), true],
  [
    "no value where the record's is too long, whatever the data's is",
    p({ status: "a".repeat(16_384), ...inData }),
    false,
  ],
  ["an accessor of the record", new Reactive("hit"), true],
  ["an accessor of the data", p({ data: new Reactive("hit") }), true],
  ["the data's where the record's throws", throwing(inData), true],
  ["nothing where the data's throws", p({ data: throwing({}) }), false],
  ["nothing where data throws", throwing({}, "data"), false],
  ["nothing where data is a text", p({ data: "abc" }), false, "length"],
  ["nothing where data is null", p({ data: null }), false],
  ["its id", { id: "hit" }, true, "id"],
  ["its id before the data's", { id: "p", data: { id: "hit" } }, false, "id"],
  ["its label", p({ label: "hit" }), true, "label"],
  [
    "its label before the data's",
    p({ label: "x", data: { label: "hit" } }),
    false,
    "label",
  ],
  [
    "the data's label where it has none",
    p({ data: { label: "hit" } }),
    true,
    "label",
  ],
  ["its type", p({ type: "hit" }), true, "type"],
  [
    "its type before the data's",
    p({ type: "x", data: { type: "hit" } }),
    false,
    "type",
  ],
])("a node's column is %s", (_, probe, fits, by = "status") => {
  // "length" of a text would be 3
  const key = by === "length" ? "3" : "hit";
  const { colors, issues } = nodeColors(probe, by, key);
  expect(colors).toEqual([fits ? HIT : BASE, CONTROL]);
  expect(issues).toEqual([]);
});

const edge = (source: string, target: string, more: object = {}) => ({
  ...{ source, target },
  ...more,
});
test.each<[string, string, object, object]>([
  ["its source", "source", edge("hit", "a"), edge("control", "a")],
  ["its target", "target", edge("a", "hit"), edge("a", "control")],
  [
    "its type",
    "type",
    edge("a", "b", { type: "hit" }),
    edge("b", "a", { type: "control" }),
  ],
  [
    "a field of its own",
    "why",
    edge("a", "b", { why: "hit" }),
    edge("b", "a", { why: "control" }),
  ],
  [
    "a field of its data",
    "why",
    edge("a", "b", { data: { why: "hit" } }),
    edge("b", "a", { why: "control" }),
  ],
])("an edge's column is %s", (_, by, probe, control) => {
  const styles = stylesOf(ENDS, [probe, control], {
    edgeRules: [byValue(by, "hit")],
  });
  expect(styles.edges.map(({ color }) => color)).toEqual([HIT, CONTROL]);
  expect(styles.given.map(({ color }) => color)).toEqual([HIT, CONTROL]);
});

test.each<[unknown, string, boolean]>([
  [1, "1", true],
  ["1", "1", true],
  [true, "true", true],
  [false, "false", true],
  [0, "0", true],
  [-0, "0", true],
  [10n, "10", true],
  ["constructor", "constructor", true],
  ["__proto__", "__proto__", true],
  ["a".repeat(16_383), "a".repeat(16_383), true],
  ["a".repeat(16_384), "a".repeat(16_384), false],
  [" 10", "10", false],
  [NaN, "NaN", false],
  [null, "null", false],
  [undefined, "undefined", false],
  [["hit"], "hit", false],
  [{ toString: () => "hit" }, "hit", false],
  [new Date(0), String(new Date(0)), false],
  [String, String(String), false],
])("case %#: the value %s under the entry %s", (value, key, fits) => {
  const { colors, issues } = nodeColors(p({ status: value }), "status", key);
  expect(colors).toEqual([fits ? HIT : BASE, CONTROL]);
  expect(issues).toEqual([]);
});

// Every object answers to these names: they are no column of a record that has no own field of them
test.each(["constructor", "__proto__"])(
  "the column %s of a record without it has no value",
  (by) => {
    const key = String((p({}) as Record<string, unknown>)[by]);
    expect(nodeColors(p({}), by, key).colors).toEqual([BASE, CONTROL]);
  },
);

test.each(["constructor", "__proto__", "toString"])(
  "a value %s without an own entry fits nothing",
  (value) => {
    const { colors, issues } = nodeColors(p({ status: value }), "status");
    expect(colors).toEqual([BASE, CONTROL]);
    expect(issues).toEqual([]);
  },
);

test("an unused, null or undefined entry, an undefined field and an unknown field of a rule are no fault", () => {
  const rule = {
    ...{ by: "status", label: "Status", domain: undefined, range: undefined },
    values: { none: null, open: undefined, never: {}, done: { color: HIT } },
  };
  const records = ["none", "open", "done"].map((status) => ({
    ...{ id: status, status },
  }));
  const { nodes, issues } = stylesOf(records, [], { nodeRules: [rule] });
  expect(nodes.map(({ color }) => color)).toEqual([BASE, BASE, HIT]);
  expect(issues).toEqual([]);
});

// The sizes of one node with this value and of one at the upper end
function sizesOf(value: unknown, domain: unknown[] = [0, 500]) {
  const records = [value, domain[1]].map((count, id) => ({ id, count }));
  const rule = { by: "count", domain, range: { size: [6, 20] } };
  const { nodes, issues } = stylesOf(records, [], { nodeRules: [rule] });
  expect(issues).toEqual([]);
  return nodes.map(({ size }) => size);
}

test.each<[unknown, number]>([
  [0, 6],
  [250, 13],
  [500, 20],
  [-1, 6],
  [501, 20],
  [Infinity, 20],
  [-Infinity, 6],
  [250n, 13],
  [10n ** 400n, 20],
  ["250", 13],
  ["12", 6.336],
  ["-0.5", 6],
  ["1e2", 8.8],
  ["1E+2", 8.8],
  ["125.75", 9.521],
  ["5e00", 6.14],
  ["1e999", 20],
  // No number: the lower style
  ...[
    " 250",
    "250 ",
    "",
    "0x10",
    "Infinity",
    "abc",
    true,
    NaN,
    "1".repeat(16_384),
  ].map((value): [unknown, number] => [value, 9]),
])("case %#: on a scale the value %s gives the size %d", (value, size) => {
  const [probe, end] = sizesOf(value);
  expect(end).toBe(20);
  expect(probe).toBeCloseTo(size, 6);
});

test.each<[string, number[], unknown, number]>([
  ["the other way", [500, 0], 0, 20],
  ["the other way", [500, 0], 125, 16.5],
  ["the other way", [500, 0], 500, 6],
  ["the other way", [500, 0], Infinity, 6],
  ["between two equal ends", [5, 5], 4, 6],
  ["between two equal ends", [5, 5], 5, 6],
  ["between two equal ends", [5, 5], 6, 6],
  ["below zero", [-10, 10], 0, 13],
])("a scale %s: %j at %s gives %d", (_, domain, value, size) => {
  expect(sizesOf(value, domain)[0]).toBeCloseTo(size, 6);
});

test.each<[string, string, number, number[]]>([
  ["#000000", "#ffffff", 0.5, [127.5, 127.5, 127.5, 1]],
  ["#f00", "#00f", 0.25, [191.25, 0, 63.75, 1]],
  ["RGB(0, 0, 0)", "Rgba(200,\n100, 40, 1)", 0.5, [100, 50, 20, 1]],
  ["rgba(0, 0, 0, 0)", "rgba(200, 100, 40, 1)", 0.5, [100, 50, 20, 0.5]],
  ["#11223344", "rgb(17, 34, 51)", 1, [17, 34, 51, 1]],
  ["#11223344", "rgb(17, 34, 51)", 0, [17, 34, 51, 0.267]],
])("between %s and %s at %d the colour is %j", (from, to, at, mixed) => {
  const rule = { by: "count", domain: [0, 1], range: { color: [from, to] } };
  const styles = stylesOf([p({ count: at })], [edge("p", "p", { count: at })], {
    nodeRules: [rule],
    edgeRules: [rule],
  });
  for (const { color } of [styles.nodes[0], styles.edges[0]]) {
    const got = channels(color as string);
    mixed.slice(0, 3).forEach((channel, i) => {
      expect(Math.abs(got[i] - channel)).toBeLessThanOrEqual(1);
    });
    expect(Math.abs(got[3] - mixed[3])).toBeLessThanOrEqual(0.01);
  }
  expect(styles.issues).toEqual([]);
});

test("a width scaled to almost nothing is almost nothing, and at the end nothing, not the default", () => {
  const edges = [0, 1e-9, 1].map((count) => edge("a", "b", { count }));
  const rule = { by: "count", domain: [0, 1], range: { width: [0, 2] } };
  const styles = stylesOf(ENDS, edges, { edgeRules: [rule] });
  const [none, little, whole] = styles.edges.map(({ width }) => width);
  expect([none, whole]).toEqual([0, 2]);
  expect(little).toBeGreaterThanOrEqual(0);
  expect(little).toBeLessThanOrEqual(0.01);
  expect(styles.issues).toEqual([]);
});

// How often each field of each rule is read for so many records
function readsFor(count: number) {
  const reads: Record<string, number> = {};
  const counted = (name: string, rule: object) =>
    Object.defineProperties(
      {},
      Object.fromEntries(
        Object.entries(rule).map(([field, value]) => [
          field,
          {
            get() {
              reads[`${name}.${field}`] = (reads[`${name}.${field}`] ?? 0) + 1;
              return value as unknown;
            },
          },
        ]),
      ),
    );
  const records = Array.from({ length: count }, (_, id) => ({
    ...{ id, source: 0, target: 0, status: "on", count: id },
  }));
  const rules = [
    counted("values", { by: "status", values: { on: { color: HIT } } }),
    counted("scale", {
      by: "count",
      domain: [0, 9],
      range: { color: [HIT, BASE] },
    }),
  ];
  stylesOf(records, records, { nodeRules: rules, edgeRules: rules });
  return reads;
}

test("the fields of the rules are read as often for 1,000 records as for one", () => {
  const one = readsFor(1);
  expect(Object.keys(one).sort()).toEqual([
    "scale.by",
    "scale.domain",
    "scale.range",
    "values.by",
    "values.values",
  ]);
  expect(readsFor(1000)).toEqual(one);
});
