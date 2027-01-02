import { expect, test, vi } from "vitest";
import { unheard } from "./issues.ts";
import { resolveNodeStyle, resolveStyles, type StyleRules } from "./style.ts";
import type {
  EdgeStyle,
  GraphEdge,
  GraphNode,
  GraphStyle,
  NodeStyle,
} from "./types.ts";

const node = { id: "a", label: "Heart", type: "organ" };
const edge = { source: "a", target: "b", type: "part_of" };

const NODE: NodeStyle = {
  shape: "circle",
  color: "#2563eb",
  size: 10,
  borderColor: "#1e3a8a",
  borderWidth: 0,
};
const EDGE: EdgeStyle = {
  color: "#6b7280",
  width: 2,
  curved: false,
  line: "solid",
};

// An edge's style as the drawing gets it: from the styles of the whole graph
function edgeStyleOf(
  of: GraphEdge,
  rules: StyleRules,
  report: (...issue: unknown[]) => void,
) {
  const styles = resolveStyles({ nodes: [], edges: [of] }, rules);
  for (const issue of styles.issues)
    if (issue.kind === "unusable-style")
      report(issue.field, issue.value, issue.of);
  return styles.edges[0];
}

test("without rules a node and an edge have the default style, and nothing is reported", () => {
  const report = vi.fn();
  expect(resolveNodeStyle(node, {}, report)).toEqual(NODE);
  expect(edgeStyleOf(edge, {}, report)).toEqual(EDGE);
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
  expect(edgeStyleOf(edge, { graphStyle, edgeStyle }, vi.fn())).toEqual({
    color: "#111111",
    width: 4,
    curved: true,
    line: "solid",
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
  expect(edgeStyleOf(edge, rules, report)).toEqual({ ...EDGE, width: 5 });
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
      edgeStyleOf({ ...edge, type }, { graphStyle: without }, report),
    ).toEqual(EDGE);
    const own = {
      nodeTypes: Object.fromEntries([[type, { size: 30 }]]),
      edgeTypes: Object.fromEntries([[type, { width: 7 }]]),
    };
    expect(
      resolveNodeStyle({ ...node, type }, { graphStyle: own }, report).size,
    ).toBe(30);
    expect(
      edgeStyleOf({ ...edge, type }, { graphStyle: own }, report)?.width,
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
  // 199 letters, the most
  `rgb(1,2,3${" ".repeat(189)})`,
  "RGB(255, 0, 128)",
  "rgba(1, 2, 3, 0.5)",
  "Rgba(1,2,3,0)",
  "rgba(0, 10, 255, 1)",
  "rgba(0, 0, 0, 1.0)",
  "rgba(1, 2, 3, .25)",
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
  expect(edgeStyleOf(edge, rules, report)?.color).toBe(color);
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
  `rgb(1,2,3${" ".repeat(190)})`,
  "rgb(1, 2)",
  "rgb(256, 0, 0)",
  "rgba(1, 2, 3, 1.5)",
  "rgba(1, 2, 3, 0.1.2)",
  "rgb(1, 2, 3) ",
  // As an application may read them from data it did not check
  0xff0000,
  null,
  [["#fff"]],
] as unknown as string[])(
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
    expect(report.mock.calls).toEqual([
      ["color", value, node],
      ["borderColor", value, node],
    ]);
    report.mockClear();
    expect(edgeStyleOf(edge, rules, report)?.color).toBe("#333333");
    expect(report.mock.calls).toEqual([["color", value, edge]]);
  },
);

test("an unreadable colour of the graph's style is reported without a node or edge", () => {
  const graphStyle: GraphStyle = {
    node: { color: "#111111" },
    nodeTypes: { organ: { color: "var(--organ)" } },
    edge: { color: "gray" },
  };
  const report = vi.fn();
  expect(resolveNodeStyle(node, { graphStyle }, report).color).toBe("#111111");
  expect(edgeStyleOf(edge, { graphStyle }, report)?.color).toBe(EDGE.color);
  expect(report.mock.calls).toEqual([
    ["nodeTypes.organ.color", "var(--organ)", undefined],
    ["color", "gray", undefined],
  ]);
});

test("the same fault in the styles of several types is told of each type, once", () => {
  const graphStyle = {
    nodeTypes: { x: { color: "red" }, y: { color: "red" }, 1: { size: 0 } },
    edgeTypes: { x: { color: "red", mark: "no" }, y: { width: -1 } },
  } as unknown as GraphStyle;
  const nodes = ["x", "x", "y", "1"].map((type, i) => ({
    ...{ id: `n${i}`, label: "" },
    type,
  }));
  const edges = ["x", "x", "y"].map((type) => ({ ...edge, type }));
  const { issues } = resolveStyles({ nodes, edges }, { graphStyle });
  const told = unheard([], issues).map((issue) =>
    issue.kind === "unusable-style" ? [issue.field, issue.value, issue.of] : [],
  );
  expect(told).toHaveLength(6);
  expect(told).toEqual(
    expect.arrayContaining([
      ["nodeTypes.x.color", "red", undefined],
      ["nodeTypes.y.color", "red", undefined],
      ["nodeTypes.1.size", 0, undefined],
      ["edgeTypes.x.color", "red", undefined],
      ["edgeTypes.x.mark", "no", undefined],
      ["edgeTypes.y.width", -1, undefined],
    ]),
  );
});

test("a fault in the style of the type null is told of null, and not of no type", () => {
  const graphStyle = {
    nodeTypes: { null: { color: "red" } },
  } as unknown as GraphStyle;
  const of = { id: "n", label: "", type: null } as unknown as GraphNode;
  const report = vi.fn();
  resolveNodeStyle(of, { graphStyle }, report);
  expect(report).toHaveBeenCalledWith("nodeTypes.null.color", "red", undefined);
});

test("with no readable colour on the way down, the default is used", () => {
  const graphStyle: GraphStyle = {
    node: { color: "blue" },
    nodeTypes: { organ: { color: "" } },
  };
  const report = vi.fn();
  const rules = { graphStyle, nodeStyle: () => ({ color: "#12" }) };
  expect(resolveNodeStyle(node, rules, report).color).toBe(NODE.color);
  expect(report).toHaveBeenCalledWith("color", "#12", node);
});

test.each([
  ["shape", "hexagon"],
  ["shape", "toString"],
  ["size", 0],
  ["size", NaN],
  ["size", "12"],
  ["borderWidth", -1],
  ["borderWidth", Infinity],
])(
  "a node's %s of %j is reported, and the next lower is used",
  (field, value) => {
    const report = vi.fn();
    const answer = { [field]: value };
    const rules = { nodeStyle: () => answer };
    expect(resolveNodeStyle(node, rules, report)).toEqual(NODE);
    expect(report.mock.calls).toEqual([[field, value, node]]);
  },
);

test.each([
  ["width", -1],
  ["width", NaN],
  ["curved", "yes"],
])(
  "an edge's %s of %j is reported, and the next lower is used",
  (field, value) => {
    const report = vi.fn();
    const answer = { [field]: value };
    const rules = { edgeStyle: () => answer };
    expect(edgeStyleOf(edge, rules, report)).toEqual(EDGE);
    expect(report.mock.calls).toEqual([[field, value, edge]]);
  },
);

test("a style whose fields are accessors, as a class with reactive fields has them, is read", () => {
  class Look {
    get color() {
      return "#111111";
    }
  }
  const look = new Look();
  expect(resolveNodeStyle(node, { nodeStyle: () => look }, vi.fn()).color).toBe(
    "#111111",
  );
});

test("the look of labels is no style of the graph: the stylesheet has it", () => {
  const graphStyle = { labelColor: "#222222" } as GraphStyle;
  const styles = resolveStyles({ nodes: [node], edges: [] }, { graphStyle });
  expect(styles).not.toHaveProperty("labelColor");
});

test("null, as unchecked data may have it, is no style", () => {
  const none = null as unknown as undefined;
  const graphStyle = {
    node: none,
    nodeTypes: none,
    edge: none,
    edgeTypes: none,
  };
  const rules = { graphStyle, nodeStyle: () => none, edgeStyle: () => none };
  const report = vi.fn();
  expect(resolveNodeStyle(node, rules, report)).toEqual(NODE);
  expect(edgeStyleOf(edge, rules, report)).toEqual(EDGE);
  expect(resolveNodeStyle(node, { graphStyle: none }, report)).toEqual(NODE);
  expect(edgeStyleOf(edge, { graphStyle: none }, report)).toEqual(EDGE);
  expect(report).not.toHaveBeenCalled();
});

test.each<Partial<NodeStyle>>([
  { shape: "circle" },
  { shape: "square" },
  { shape: "diamond" },
  { shape: "triangle" },
  { shape: "octagon" },
  { shape: "rectangle" },
  { borderWidth: 0 },
])("a node's own %j goes over the graph's", (own) => {
  const under = own.shape === "square" ? "circle" : "square";
  const graphStyle: GraphStyle = { node: { shape: under, borderWidth: 3 } };
  const report = vi.fn();
  const rules = { graphStyle, nodeStyle: () => own };
  expect(resolveNodeStyle(node, rules, report)).toMatchObject(own);
  expect(report).not.toHaveBeenCalled();
});

test("an edge's own width of 0 goes over the graph's", () => {
  const rules = {
    graphStyle: { edge: { width: 3 } },
    edgeStyle: () => ({ width: 0 }),
  };
  const report = vi.fn();
  expect(edgeStyleOf(edge, rules, report)?.width).toBe(0);
  expect(report).not.toHaveBeenCalled();
});

test("a style function that throws is heard of where nobody else is told", () => {
  const nodeStyle = () => {
    throw new Error("no data");
  };
  expect(() => resolveNodeStyle(node, { nodeStyle }, vi.fn())).toThrow(
    "no data",
  );
});

test("a type has only the style that is given for it, and not one that the object of styles inherits", () => {
  const nodeTypes = Object.create({
    organ: { size: 12 },
  }) as NonNullable<GraphStyle["nodeTypes"]>;
  const graphStyle: GraphStyle = { nodeTypes };
  expect(resolveNodeStyle(node, { graphStyle }, vi.fn())).toEqual(NODE);
});
