// Rules by column where they are seen: over and under the other styles, on a dark ground, after a change, and not in
// the legend.
import { render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawings, drawnGraph } from "../../test/drawn-graph.ts";
import { styleWith } from "../../test/rules-stage.ts";
import RulesHost from "../../test/RulesHost.svelte";
import { lookOf } from "./edge-look.ts";
import { GraphLegend } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const one = (by: string, value: string, style: object) => ({
  by,
  values: { [value]: style },
});
const NODES = [
  { id: "a", label: "Heart", type: "organ", status: "draft" },
  { id: "b", label: "Aorta", type: "vessel" },
];

// Each layer sets its own field and every field above it, so each field shows which layer won it
test("a node's style is, field by field: default, all, its type's, the rules in turn, the callback's", async () => {
  const [all, type, first, second, own] = [
    "#111111",
    "#222222",
    "#333333",
    "#444444",
    "#555555",
  ];
  const graphStyle = styleWith({
    node: {
      shape: "diamond",
      color: all,
      size: 11,
      borderColor: all,
      borderWidth: 1,
    },
    nodeTypes: {
      organ: { shape: "square", color: type, size: 12, borderColor: type },
    },
    nodeRules: [
      one("status", "draft", { color: first, size: 13, borderColor: first }),
      one("status", "draft", { color: second, borderColor: second }),
    ],
  });
  const drawn = await drawnGraph({
    ...{ nodes: NODES, edges: [], graphStyle },
    nodeStyle: () => ({ borderColor: own }),
  });
  expect(drawn.styled().nodes[0]).toEqual({
    shape: "square",
    color: second,
    size: 13,
    borderColor: own,
    borderWidth: 1,
  });
});

test("an edge's style is, field by field: default, all, its type's, the rules in turn, the callback's", async () => {
  const [all, type, first, second] = [
    "#111111",
    "#222222",
    "#333333",
    "#444444",
  ];
  const graphStyle = styleWith({
    edge: { color: all, width: 3, curved: true },
    edgeTypes: { part_of: { color: type, width: 4, curved: false } },
    edgeRules: [
      one("evidence", "weak", { color: first, width: 5, curved: true }),
      one("evidence", "weak", { color: second }),
    ],
  });
  const drawn = await drawnGraph({
    nodes: NODES,
    edges: [
      { source: "a", target: "b", type: "part_of", evidence: "weak" } as never,
    ],
    graphStyle,
    edgeStyle: () => ({ curved: false }),
  });
  const style = { color: second, width: 5, curved: false };
  expect(drawn.styled().edges).toEqual([{ ...style, line: "solid" }]);
  expect(drawn.styled().given).toEqual([style]);
});

test("on a dark ground an edge keeps the colour and width that a rule gives it", async () => {
  const graphStyle = styleWith({
    edgeRules: [one("evidence", "weak", { color: "#a16207", width: 4 })],
  });
  const drawn = await drawnGraph({
    nodes: NODES,
    edges: [
      { source: "a", target: "b", evidence: "weak" } as never,
      { source: "b", target: "a" },
    ],
    graphStyle,
  });
  const dark = { ground: "dark", share: 1 } as const;
  const [ruled, other] = [0, 1].map((index) => {
    const { color, width } = lookOf(
      index,
      { isMain: false },
      drawn.styled(),
      dark,
    );
    return { color, width };
  });
  expect(ruled).toEqual({ color: "#a16207", width: 4 });
  // What the drawing gives an edge of which the application says nothing
  expect(other).toEqual({ color: "#6f7785", width: 1 });
});

test("a value that is changed in place in the application's state is drawn with the new look", async () => {
  const stage = await drawings();
  const { component } = render(RulesHost);
  await stage.loaded();
  const look = () => {
    const [{ color, size }] = stage.styled().nodes;
    return { color, size };
  };
  expect(look()).toEqual({ color: "#a16207", size: 6 });
  (component as unknown as { publish(): void }).publish();
  flushSync();
  await tick();
  expect(look()).toEqual({ color: "#15803d", size: 20 });
});

const TYPED = {
  nodeTypes: { organ: { color: "#111111", size: 12 } },
  edgeTypes: { part_of: { color: "#222222" } },
};
const LOOK = { color: "#ff0000" };
const scaled = { domain: [0, 1], range: { color: ["#ff0000", "#00ff00"] } };
const RULES = [
  one("type", "organ", LOOK),
  one("type", "part_of", LOOK),
  one("id", "organ", LOOK),
  one("label", "", LOOK),
  { by: "type", ...scaled },
  // Faulty ones: the legend says nothing of them
  { by: 5 },
  null,
];
const samples = (graphStyle: object) => {
  const { container, unmount } = render(GraphLegend, {
    graphStyle: styleWith(graphStyle),
  });
  const drawn = [...container.querySelectorAll("svg")].map(
    (svg) => svg.innerHTML,
  );
  unmount();
  return drawn;
};

// A guard: green while there are no rules
test("the legend shows what a type gives and nothing of the rules, and warns of none", () => {
  const warned = vi.spyOn(console, "warn");
  const plain = samples(TYPED);
  expect(plain).toHaveLength(2);
  expect(samples({ ...TYPED, nodeRules: RULES, edgeRules: RULES })).toEqual(
    plain,
  );
  expect(warned).not.toHaveBeenCalled();
});

// A guard: green while there are no rules
test.each(["nodeRules", "edgeRules"])(
  "a style whose %s throws when read does not take the legend away",
  (list) => {
    const graphStyle = Object.defineProperty({ ...TYPED }, list, {
      get() {
        throw new Error("gone");
      },
    });
    render(GraphLegend, { graphStyle });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  },
);
