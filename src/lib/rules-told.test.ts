// A rule by column that cannot be used is told with its place, once, and all else goes on.
import { render } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { channels, styleWith } from "../../test/rules-stage.ts";
import { GraphView, type DataIssue, type GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const [GOOD, OTHER] = ["#222222", "#333333"];
const NODES = ["a", "b", "c"].map((id) => ({
  ...{ id, label: id, status: "draft" },
}));
const EDGES = ["b", "c", "a"].map((target) => ({
  ...{ source: "a", target, status: "draft" },
}));
const GONE = new Error("gone");
const gone = () => {
  throw GONE;
};
const throwing = (rule: object, field: string | number) =>
  Object.defineProperty(rule, field, { enumerable: true, get: gone });

async function shown(rules: object, more: Partial<GraphViewProps> = {}) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const drawn = await drawnGraph({
    ...{ nodes: NODES, edges: EDGES, graphStyle: styleWith(rules) },
    ondataissue,
    ...more,
  });
  flushSync();
  const told = ondataissue.mock.calls.map(([issue]) => issue);
  return { told, styled: drawn.styled() };
}
const unusableStyle = (field: string, value: unknown) => ({
  ...{ kind: "unusable-style", field, value },
});

const KINDS = [
  { list: "nodeRules", of: "nodes", thick: "size" },
  { list: "edgeRules", of: "edges", thick: "width" },
] as const;

const scale = { by: "status", domain: [0, 1] };
const color = [GOOD, OTHER];
const WHOLE = Symbol("the rule itself");
// The faulty rule, where in it the fault is, and what stands there
const FAULTS: [string, unknown, string, unknown][] = [
  ["a number", 5, "", 5],
  ["a text", "status", "", "status"],
  ["null", null, "", null],
  ["a rule with a column only", { by: "status" }, "", WHOLE],
  [
    "a rule with values and a domain",
    { by: "status", values: {}, domain: [0, 1] },
    "",
    WHOLE,
  ],
  ["no column", { values: {} }, ": by", undefined],
  ["a number for a column", { by: 5, values: {} }, ": by", 5],
  ["an empty column", { by: "", values: {} }, ": by", ""],
  ["a column that throws", throwing({ values: {} }, "by"), ": by", GONE],
  [
    "a column that no record has",
    { by: "absent", values: {} },
    ": by",
    "absent",
  ],
  [
    "a column that is only what every object has",
    { by: "toString", values: {} },
    ": by",
    "toString",
  ],
  ["a number for values", { by: "status", values: 5 }, ": values", 5],
  ["values that throw", throwing({ by: "status" }, "values"), ": values", GONE],
  ["no domain", { by: "status", range: { color } }, ": domain", undefined],
  ...[[0], [0, 1, 2], [0, Infinity], [0, "1"], [-1.7e308, 1.7e308], "0"].map(
    (domain): [string, unknown, string, unknown] => [
      `the domain ${JSON.stringify(domain)}`,
      { by: "status", domain, range: { color } },
      ": domain",
      domain,
    ],
  ),
  [
    "a domain that throws",
    throwing({ by: "status", range: { color } }, "domain"),
    ": domain",
    GONE,
  ],
  ["no range", scale, ": range", undefined],
  ["a number for a range", { ...scale, range: 5 }, ": range", 5],
  ["an empty range", { ...scale, range: {} }, ": range", {}],
  ["a range that throws", throwing({ ...scale }, "range"), ": range", GONE],
];

test.each(
  KINDS.flatMap(({ list, of, thick }) =>
    FAULTS.map((fault) => [list, ...fault, of, thick] as const),
  ),
)(
  "%s: %s is told by its place, once, and the rules around it go on",
  async (list, _, faulty, at, value, of, thick) => {
    const before = { by: "status", values: { draft: { color: GOOD } } };
    const after = { by: "status", values: { draft: { [thick]: 7 } } };
    const { told, styled } = await shown({ [list]: [before, faulty, after] });
    expect(told).toEqual([
      unusableStyle(`${list} 2${at}`, value === WHOLE ? faulty : value),
    ]);
    expect(styled[of][0]).toMatchObject({ color: GOOD, [thick]: 7 });
  },
);

test.each(KINDS)(
  "$list: one that cannot be read is told by its place",
  async ({ list }) => {
    const rules = throwing([{ by: "status", values: {} }, {}], 1);
    const { told } = await shown({ [list]: rules });
    expect(told).toEqual([unusableStyle(`${list} 2`, GONE)]);
  },
);

test.each(
  KINDS.flatMap(({ list }) =>
    (
      [
        ["a text", "status"],
        ["an object", { by: "status" }],
        ["a set", new Set([{ by: "status", values: {} }])],
        ["a number", 5],
      ] as const
    ).map(([what, value]) => [list, what, value] as const),
  ),
)("%s that is %s, no list, is told", async (list, _, value) => {
  const { told } = await shown({ [list]: value });
  expect(told).toEqual([unusableStyle(list, value)]);
});

test.each(KINDS)(
  "$list: a list that throws when it is counted is told",
  async ({ list }) => {
    const rules = new Proxy([], { get: gone });
    const { told } = await shown({ [list]: rules });
    expect(told).toEqual([unusableStyle(list, GONE)]);
  },
);

test.each(KINDS)(
  "$list that is null is none, and nothing is told",
  async ({ list }) => {
    const { told } = await shown({ [list]: null });
    expect(told).toEqual([]);
  },
);

test("a value whose style throws is told, and the others go on", async () => {
  const values = throwing({ draft: { size: 30 } }, "final");
  const { told, styled } = await shown({
    nodeRules: [{ by: "status", values }],
  });
  expect(told).toEqual([unusableStyle("nodeRules 1: values.final", GONE)]);
  expect(styled.nodes[0].size).toBe(30);
});

// As the fields of Svelte's state in a class are
class Concept {
  id = "a";
  label = "a";
  get rank() {
    return undefined;
  }
}
test("a column that the application's class has is not told, also where no record has a value in it", async () => {
  const rule = { by: "rank", values: {} };
  const { told } = await shown(
    { nodeRules: [rule] },
    {
      nodes: [new Concept()],
      edges: [],
    },
  );
  expect(told).toEqual([]);
});

test.each(KINDS)("$list that throws is told", async ({ list }) => {
  const { told } = await shown(throwing({}, list));
  expect(told).toEqual([unusableStyle(list, GONE)]);
});

// The field of one value or of the range that cannot be used; all else of the rule works
const NODE_FIELDS: [string, object, string, unknown, object][] = [
  [
    "a colour under a value",
    { values: { draft: { color: "red", size: 30 } } },
    "values.draft.color",
    "red",
    { size: 30 },
  ],
  [
    "a colour in place of a style",
    { values: { draft: { size: 30 }, final: "#222222" } },
    "values.final",
    "#222222",
    { size: 30 },
  ],
  [
    "a list in place of a style",
    { values: { draft: { size: 30 }, final: ["#222222"] } },
    "values.final",
    ["#222222"],
    { size: 30 },
  ],
  [
    "a field under a value that throws",
    { values: { draft: throwing({ size: 30 }, "color") } },
    "values.draft.color",
    GONE,
    { size: 30 },
  ],
  ...(
    [
      ["size", [1]],
      ["size", 5],
      ["size", [0, 10]],
      ["shape", ["circle", "square"]],
      ["borderWidth", [1, 2]],
    ] as const
  ).map(([field, value]): [string, object, string, unknown, object] => [
    `${field} ${JSON.stringify(value)} in a range`,
    { domain: [0, 1], range: { [field]: value, color } },
    `range.${field}`,
    value,
    { color: channels(OTHER) },
  ]),
  [
    "a colour in a range",
    { domain: [0, 1], range: { color: ["red", GOOD], size: [6, 20] } },
    "range.color",
    ["red", GOOD],
    { size: 20 },
  ],
  [
    "a field of a range that throws",
    { domain: [0, 1], range: throwing({ color }, "size") },
    "range.size",
    GONE,
    { color: channels(OTHER) },
  ],
];
const EDGE_FIELDS: typeof NODE_FIELDS = [
  [
    "a colour under a value",
    { values: { draft: { color: "red", width: 7 } } },
    "values.draft.color",
    "red",
    { width: 7 },
  ],
  [
    "curved in a range",
    { domain: [0, 1], range: { curved: [true, false], color } },
    "range.curved",
    [true, false],
    { color: channels(OTHER) },
  ],
  [
    "a width in a range",
    { domain: [0, 1], range: { width: [1, 51], color } },
    "range.width",
    [1, 51],
    { color: channels(OTHER) },
  ],
];

test.each([
  ...NODE_FIELDS.map((one) => ["nodeRules", "nodes", ...one] as const),
  ...EDGE_FIELDS.map((one) => ["edgeRules", "edges", ...one] as const),
])(
  "%s (%s): %s is told, and the rest of the rule works",
  async (list, of, _, rule, at, value, rest) => {
    const records = { nodes: NODES, edges: EDGES }[of].map((one) => ({
      ...one,
      count: 1,
    }));
    const by = "values" in rule ? "status" : "count";
    const { told, styled } = await shown(
      {
        [list]: [
          { by: "status", values: {} },
          { by, ...rule },
        ],
      },
      { [of]: records },
    );
    expect(told).toEqual([unusableStyle(`${list} 2: ${at}`, value)]);
    // A mixed colour may be spelled in any way
    const [style] = styled[of];
    expect({ ...style, color: channels(style.color as string) }).toMatchObject(
      rest,
    );
  },
);

test.each(KINDS)(
  "$list: a column counts that any record has, also as null, in data only, or on a hidden one",
  async ({ list }) => {
    const more = [{ gone: null }, { data: { rank: 1 } }, { secret: "x" }];
    const rules = ["gone", "rank", "secret", "absent"].map((by) => ({
      ...{ by, values: {} },
    }));
    const { told } = await shown(
      { [list]: rules },
      {
        nodes: NODES.map((node, i) => ({ ...node, ...more[i] })),
        edges: EDGES.map((edge, i) => ({ ...edge, ...more[i] })),
        // It hides c, and with it the edge to c
        showNode: (node) => node.id !== "c",
      },
    );
    expect(told).toEqual([unusableStyle(`${list} 4: by`, "absent")]);
  },
);

test.each([
  ["no records at all", [], ["nodeRules", "edgeRules"]],
  ["nodes and no edges", NODES, ["edgeRules"]],
])(
  "with %s a column is missed only where there are records that could have it",
  async (_, nodes, lists) => {
    const rules = [
      { by: "absent", values: {} },
      { by: 5, values: {} },
    ];
    const ondataissue = vi.fn<(issue: DataIssue) => void>();
    const graphStyle = styleWith(
      Object.fromEntries(lists.map((list) => [list, rules])),
    );
    // Without nodes no drawing is made, and the issues are told all the same
    render(GraphView, {
      ...{ nodes, edges: [], label: "Anatomy", graphStyle, ondataissue },
    });
    flushSync();
    await tick();
    expect(ondataissue.mock.calls.map(([issue]) => issue)).toEqual(
      lists.map((list) => unusableStyle(`${list} 2: by`, 5)),
    );
  },
);
