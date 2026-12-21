import { expect, test, vi } from "vitest";
import { resolveEdgeStyle, resolveNodeStyle } from "./style.ts";
import type { EdgeStyle, GraphStyle, NodeStyle } from "./types.ts";

const node = { id: "a", label: "Heart", type: "organ" };
const edge = { source: "a", target: "b", type: "part_of" };

const NODE: NodeStyle = {
  shape: "circle",
  color: "#2563eb",
  size: 10,
  borderColor: "#1e3a8a",
  borderWidth: 0,
};
const EDGE: EdgeStyle = { color: "#6b7280", width: 2, curved: false };

test("without rules a node and an edge have the default style, and nothing is reported", () => {
  const report = vi.fn();
  expect(resolveNodeStyle(node, {}, report)).toEqual(NODE);
  expect(resolveEdgeStyle(edge, {}, report)).toEqual(EDGE);
  expect(report).not.toHaveBeenCalled();
});

// Each layer sets its own field and every field above it, so each field shows which layer won it
test("a node's style is, field by field: default, the graph's, its type's, the callback's", () => {
  const graphStyle: GraphStyle = {
    node: { color: "#111111", size: 11, borderColor: "#111111" },
    nodeTypes: {
      organ: { size: 12, borderColor: "#222222" },
      other: { shape: "square", borderWidth: 9 },
    },
  };
  const nodeStyle = vi.fn(() => ({ borderColor: "#333333" }));
  expect(resolveNodeStyle(node, { graphStyle, nodeStyle }, vi.fn())).toEqual({
    shape: "circle",
    color: "#111111",
    size: 12,
    borderColor: "#333333",
    borderWidth: 0,
  });
  expect(nodeStyle).toHaveBeenCalledWith(node);
});

test("an edge's style is, field by field: default, the graph's, its type's, the callback's", () => {
  const graphStyle: GraphStyle = {
    edge: { color: "#111111", width: 3, curved: true },
    edgeTypes: {
      part_of: { width: 4, curved: false },
      other: { color: "#999999" },
    },
  };
  const edgeStyle = vi.fn(() => ({ curved: true }));
  expect(resolveEdgeStyle(edge, { graphStyle, edgeStyle }, vi.fn())).toEqual({
    color: "#111111",
    width: 4,
    curved: true,
  });
  expect(edgeStyle).toHaveBeenCalledWith(edge);
});

test("an undefined field, or a callback without an answer, erases nothing below it", () => {
  const graphStyle: GraphStyle = {
    node: { color: "#111111", size: 20 },
    nodeTypes: { organ: { color: undefined, size: undefined } },
    edge: { width: 5 },
  };
  const rules = {
    graphStyle,
    nodeStyle: () => ({ color: undefined }),
    edgeStyle: () => undefined,
  };
  const report = vi.fn();
  expect(resolveNodeStyle(node, rules, report)).toEqual({
    ...NODE,
    color: "#111111",
    size: 20,
  });
  expect(resolveEdgeStyle(edge, rules, report)).toEqual({ ...EDGE, width: 5 });
  expect(report).not.toHaveBeenCalled();
});

// Names a plain object already answers to. As own entries (Object.fromEntries makes even "__proto__" one) they are
// types like any other.
test.each(["constructor", "__proto__", "toString"])(
  "a type named %s is styled by its own entry, and by nothing without one",
  (type) => {
    const report = vi.fn();
    const without = { nodeTypes: {}, edgeTypes: {} };
    expect(
      resolveNodeStyle({ ...node, type }, { graphStyle: without }, report),
    ).toEqual(NODE);
    expect(
      resolveEdgeStyle({ ...edge, type }, { graphStyle: without }, report),
    ).toEqual(EDGE);
    const own = {
      nodeTypes: Object.fromEntries([[type, { size: 30 }]]),
      edgeTypes: Object.fromEntries([[type, { width: 7 }]]),
    };
    expect(
      resolveNodeStyle({ ...node, type }, { graphStyle: own }, report).size,
    ).toBe(30);
    expect(
      resolveEdgeStyle({ ...edge, type }, { graphStyle: own }, report).width,
    ).toBe(7);
    expect(report).not.toHaveBeenCalled();
  },
);

test.each([
  "#abc",
  "#ABCD",
  "#a1B2c3",
  "#A1b2C3d4",
  "rgb(1,2,3)",
  "RGB(255, 0, 128)",
  "rgba(1, 2, 3, 0.5)",
  "Rgba(1,2,3,0)",
])("the colour %s is read", (color) => {
  const report = vi.fn();
  const rules = {
    nodeStyle: () => ({ color, borderColor: color }),
    edgeStyle: () => ({ color }),
  };
  expect(resolveNodeStyle(node, rules, report)).toMatchObject({
    color,
    borderColor: color,
  });
  expect(resolveEdgeStyle(edge, rules, report).color).toBe(color);
  expect(report).not.toHaveBeenCalled();
});

test.each([
  "",
  "#12",
  "#12345",
  "#1234567",
  "#ggg",
  "123456",
  "red",
  "transparent",
  "var(--brand)",
  "color-mix(in srgb, #000 50%, #fff)",
  "hsl(0, 100%, 50%)",
  "rgb(1 2 3)",
  "rgb(1, 2)",
])(
  "the colour %j is reported with its node or edge, and the next lower one is used",
  (value) => {
    const report = vi.fn();
    const rules = {
      graphStyle: {
        node: { color: "#111111", borderColor: "#222222" },
        edge: { color: "#333333" },
      },
      nodeStyle: () => ({ color: value, borderColor: value }),
      edgeStyle: () => ({ color: value }),
    };
    expect(resolveNodeStyle(node, rules, report)).toMatchObject({
      color: "#111111",
      borderColor: "#222222",
    });
    expect(report).toHaveBeenCalledWith(value, node);
    report.mockClear();
    expect(resolveEdgeStyle(edge, rules, report).color).toBe("#333333");
    expect(report.mock.calls).toEqual([[value, edge]]);
  },
);

test("an unreadable colour of the graph's style is reported with that style", () => {
  const graphStyle: GraphStyle = {
    node: { color: "#111111" },
    nodeTypes: { organ: { color: "var(--organ)" } },
    edge: { color: "gray" },
  };
  const report = vi.fn();
  expect(resolveNodeStyle(node, { graphStyle }, report).color).toBe("#111111");
  expect(resolveEdgeStyle(edge, { graphStyle }, report).color).toBe(EDGE.color);
  expect(report.mock.calls).toEqual([
    ["var(--organ)", graphStyle],
    ["gray", graphStyle],
  ]);
});

test("with no readable colour on the way down, the default is used", () => {
  const graphStyle: GraphStyle = {
    node: { color: "blue" },
    nodeTypes: { organ: { color: "" } },
  };
  const report = vi.fn();
  const rules = { graphStyle, nodeStyle: () => ({ color: "#12" }) };
  expect(resolveNodeStyle(node, rules, report).color).toBe(NODE.color);
  expect(report).toHaveBeenCalledWith("#12", node);
});
