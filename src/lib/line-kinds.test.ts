// The kind of an edge's line, solid, dashed or dotted: from which style it comes, and what cannot be used. When the
// drawing is made anew for it is line-programs.test.ts.
import { afterEach, expect, test, vi } from "vitest";
import { flushSync } from "svelte";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { kindsOf } from "../../test/line-kinds.ts";
import { styleWith } from "../../test/rules-stage.ts";
import type { DataIssue, GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES = ["a", "b", "c"].map((id) => ({ id, label: id }));
const EDGES = [
  { source: "a", target: "b", type: "excludes", evidence: "weak" },
  { source: "b", target: "c", type: "excludes", evidence: "strong" },
  { source: "c", target: "a", type: "part_of", evidence: "strong" },
];

async function shown(look: object, more: Partial<GraphViewProps> = {}) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const drawn = await drawnGraph({
    ...{ nodes: NODES, edges: EDGES, graphStyle: styleWith(look) },
    ondataissue,
    ...more,
  });
  flushSync();
  const told = ondataissue.mock.calls.map(([issue]) => issue);
  return { told, styled: drawn.styled() };
}
const unusable = (field: string, value: unknown) => ({
  ...{ kind: "unusable-style", field, value },
});

const ruled = (values: object) => [{ by: "evidence", values }];
const answer = (of: (type: string) => object) => ({
  edgeStyle: ({ type }: { type?: string | undefined }) => of(type!),
});

test.each<[string, object, Partial<GraphViewProps>, string[]]>([
  ["nothing says one", {}, {}, ["solid", "solid", "solid"]],
  [
    "one for all",
    { edge: { line: "dashed" } },
    {},
    ["dashed", "dashed", "dashed"],
  ],
  [
    "a type's over the one for all",
    { edge: { line: "dotted" }, edgeTypes: { excludes: { line: "dashed" } } },
    {},
    ["dashed", "dashed", "dotted"],
  ],
  [
    "a rule's over the type's",
    {
      edgeTypes: { excludes: { line: "dashed" } },
      edgeRules: ruled({ weak: { line: "dotted" } }),
    },
    {},
    ["dotted", "dashed", "solid"],
  ],
  [
    "the function's over all, solid over a dashed one too",
    {
      edge: { line: "dashed" },
      edgeRules: ruled({ weak: { line: "dotted" } }),
    },
    answer((type) => (type === "excludes" ? { line: "solid" } : {})),
    ["solid", "solid", "dashed"],
  ],
  [
    "kept where a higher style says other fields only",
    {
      edge: { line: "dashed" },
      edgeTypes: { excludes: { color: "#222222" } },
      edgeRules: ruled({ weak: { width: 4 } }),
    },
    answer(() => ({ curved: true })),
    ["dashed", "dashed", "dashed"],
  ],
])("the line of an edge: %s", async (_, look, more, kinds) => {
  const { told, styled } = await shown(look, more);
  expect(kindsOf(styled)).toEqual(kinds);
  expect(told).toEqual([]);
});

test.each<unknown>([
  ...["wavy", "Dashed", "", "toString", "constructor", "__proto__"],
  ...[3, true, ["dashed"], {}, { light: "dashed", dark: "dotted" }],
])("%j is no kind of line: told, and the lower style counts", async (value) => {
  const { told, styled } = await shown({
    edge: { line: "dotted" },
    edgeTypes: { part_of: { line: value } },
  });
  expect(told).toEqual([unusable("edgeTypes.part_of.line", value)]);
  expect(kindsOf(styled)).toEqual(["dotted", "dotted", "dotted"]);
});

const DOTTED = { line: "dotted" };

test.each<[string, object, Partial<GraphViewProps>, object]>([
  [
    "a rule's value",
    { edgeRules: ruled({ weak: { line: "wavy" } }) },
    {},
    unusable("edgeRules 1: values.weak.line", "wavy"),
  ],
  [
    "the function's answer",
    {},
    answer((type) => (type === "part_of" ? { line: "wavy" } : {})),
    { ...unusable("line", "wavy"), of: EDGES[2] },
  ],
])("in %s it is told by its place", async (_, look, more, issue) => {
  const { told, styled } = await shown({ edge: DOTTED, ...look }, more);
  expect(told).toEqual([issue]);
  expect(kindsOf(styled)).toEqual(["dotted", "dotted", "dotted"]);
});

test.each([
  ["beside a width", { width: [3, 3], line: ["solid", "dashed"] }, 3],
  ["alone", { line: ["solid", "dashed"] }, 2],
])("a scale gives no line, which is told: %s", async (_, range, width) => {
  const { told, styled } = await shown(
    {
      edge: DOTTED,
      edgeRules: [{ by: "n", domain: [0, 1], range }],
    },
    { edges: EDGES.map((edge) => ({ ...edge, n: 1 })) },
  );
  expect(told).toEqual([unusable("edgeRules 1: range.line", range.line)]);
  expect(kindsOf(styled)).toEqual(["dotted", "dotted", "dotted"]);
  expect(styled.edges.map((edge) => edge.width)).toEqual([width, width, width]);
});

test("nodes have no line: it is passed over as any field that they have not", async () => {
  const { told, styled } = await shown({ node: { line: "wavy" } });
  expect(told).toEqual([]);
  expect(styled.nodes[0]).not.toHaveProperty("line");
});

// As `curved`: a state changes colour and width, and what else it says is passed over without a word
test("a state that says a line changes nothing of the edge's, and nothing is told", async () => {
  const state = { color: "#222222", line: "solid", curved: true };
  const { told, styled } = await shown({
    edge: { line: "dashed" },
    states: { edge: { hovered: state, muted: { ...state, line: "wavy" } } },
  });
  expect(told).toEqual([]);
  expect(styled.states.edge).toEqual({
    hovered: { color: "#222222" },
    selected: { color: "#d97706", width: 4 },
    muted: { color: "#222222" },
  });
  expect(kindsOf(styled)).toEqual(["dashed", "dashed", "dashed"]);
});
