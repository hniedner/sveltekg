// What lines of other looks have in common where they leave a box together, and that all else keeps its own look.
import { beforeAll, expect, test } from "vitest";
import { laid, type Scene } from "../../test/box-ranks.ts";
import { DASHED } from "./dashes.ts";
import { putNode, putNodes, restyle } from "./graph.ts";
import { fetched } from "./layout/loaded.ts";
import { resolveStyles } from "./style.ts";
import type { EdgeStyle, GraphEdge, GraphStyle } from "./types.ts";

beforeAll(() => fetched("hierarchy"));

const nodeTypes = { box: { box: {} } };
const TYPES = {
  has: { color: "#0000d0" },
  may: { color: "#0000d0", line: "dashed" },
  not: { color: "#d00000" },
  // As "has" and as "not", written in other words
  same: { color: "rgb(0, 0, 208)" },
  also: { color: "#D00000" },
} as const;

// Each "a b:type" is an edge from a to b
function drawn(
  edges: string,
  direction: "LR" | "RL" | "TB" | "BT",
  { type = "box", edge }: { type?: string; edge?: Partial<EdgeStyle> } = {},
) {
  const all = edges.split(", ").map((each): GraphEdge => {
    const [source, target, kind] = each.split(/[ :]/);
    return { source, target, type: kind };
  });
  const ids = [
    ...new Set(all.flatMap(({ source, target }) => [source, target])),
  ];
  const graphStyle: GraphStyle = {
    nodeTypes,
    edgeTypes: TYPES,
    ...(edge && { edge }),
  };
  const scene: Scene = {
    data: {
      nodes: ids.map((id) => ({ id, label: `box ${id}`, type })),
      edges: all,
    },
    graphStyle,
    options: { direction },
    view: {
      width: direction.length === 2 && "LR RL".includes(direction) ? 1140 : 100,
      height: 600,
    },
  };
  return laid(scene);
}

const lengthOf = (through: readonly { x: number; y: number }[]) =>
  through
    .slice(1)
    .reduce(
      (sum, { x, y }, i) =>
        sum + Math.hypot(x - through[i].x, y - through[i].y),
      0,
    );

/** Of each line, how long its piece in common is at its source and at its target */
const pieces = ({ lines }: ReturnType<typeof drawn>) =>
  Object.fromEntries(
    lines.map(({ edge, from, to, through }) => {
      const { source = 0, target = 0 } = edge.shared ?? {};
      const long = lengthOf(through);
      return [`${from} ${to}`, [source * long, target * long]];
    }),
  );

const MIXED = "m a:has, m b:may, m c:not";

test("side by side lines of other looks are plain up to where they part, and each has its own look from there", () => {
  const all = drawn(MIXED, "LR");
  const found = pieces(all);
  for (const { from, to, through, edge } of all.lines) {
    const [source, target] = found[`${from} ${to}`];
    // One of them leads on level
    if (through[0].y === through.at(-1)!.y) continue;
    // Up to where it leaves the height of its box
    const level = through.filter(({ y }) => y === through[0].y).at(-1)!;
    expect(source).toBeCloseTo(level.x - through[0].x, 0);
    expect(target).toBe(0);
    expect(edge.shared!.color).toEqual([75, 85, 99]);
  }
});

const DOWN = ["TB", "BT"] as const;

test("in one column a line is plain down to where the last one of another look has left it", () => {
  const all = drawn(MIXED, "TB");
  const found = pieces(all);
  const turnOf = (target: string) => {
    const { through } = all.lines.find(({ to }) => to === target)!;
    return lengthOf(through.slice(0, 3));
  };
  expect(found["m a"][0]).toBeCloseTo(turnOf("a"), 0);
  expect(found["m b"][0]).toBeCloseTo(turnOf("b"), 0);
  // The red one goes on alone
  expect(found["m c"][0]).toBeCloseTo(turnOf("b"), 0);
  expect(turnOf("c")).toBeGreaterThan(turnOf("b") + 20);
});

// Each has a lane of its own there, and all leave the box at the middle of its side
const levelOf = ({ through }: ReturnType<typeof drawn>["lines"][number]) =>
  Math.abs(through[1].x - through[0].x);

test("in one column lines to lanes of their own are plain up to where they part from the next", () => {
  const all = drawn(MIXED, "BT");
  const levels = all.lines.map(levelOf);
  expect(new Set(levels.map(Math.round)).size).toBe(3);
  const found = pieces(all);
  const [, middle] = levels.toSorted((a, b) => b - a);
  for (const line of all.lines)
    expect(found[`${line.from} ${line.to}`][0]).toBeCloseTo(
      Math.min(levelOf(line), middle),
      0,
    );
});

test.each(DOWN)(
  "%s: a box that is dragged a little leaves the lines of the others plain where they leave together",
  (direction) => {
    const all = drawn(MIXED, direction);
    for (const [id, by] of [
      ["b", -10],
      ["m", 20],
    ] as const) {
      const key = all.graph.findNode((_, { node }) => node.id === id)!;
      const { x, y } = all.graph.getNodeAttributes(key);
      putNode(all.graph, key, { x, y: y + by });
      all.graph.forEachEdge((_, edge) =>
        expect(edge.shared!.source).toBeGreaterThan(0.1),
      );
    }
  },
);

test("lines of which all but one look alike have their own look from where that one leaves", () => {
  const found = pieces(drawn("m a:has, m b:not, m c:has, m d:has", "TB"));
  expect(found["m c"][0]).toBeCloseTo(found["m b"][0], 0);
  expect(found["m d"][0]).toBeCloseTo(found["m b"][0], 0);
});

test("two boxes on one place have a line without a length", () => {
  const { graph } = drawn(MIXED, "TB");
  const [to] = graph.filterNodes((_, { node }) => node.id === "b");
  const [from] = graph.filterNodes((_, { node }) => node.id === "m");
  const { x, y } = graph.getNodeAttributes(from);
  putNode(graph, to, { x, y });
  graph.forEachEdge((_, { shared, struckAt }) => {
    expect(Object.values(shared ?? {}).flat()).not.toContain(NaN);
    expect(struckAt).not.toBe(NaN);
  });
});

test("lines that come to one box together are so at their ends", () => {
  const all = pieces(drawn("a m:has, b m:may, c m:not", "BT"));
  for (const [source, target] of Object.values(all)) {
    expect(source).toBe(0);
    expect(target).toBeGreaterThan(20);
  }
  const sides = pieces(drawn("a x:has, b x:not", "LR"));
  for (const [source, target] of Object.values(sides)) {
    expect(source).toBe(0);
    expect(target).toBeGreaterThan(20);
  }
});

test.each([
  "m a:has, m b:has",
  "m a:has",
  "m a:has, m b:same",
  "m a:not, m b:also",
])(
  "lines that look alike, or leave a box alone, keep their look: %s",
  (edges) => {
    for (const direction of ["LR", "TB"] as const)
      for (const { edge } of drawn(edges, direction).lines)
        expect(edge.shared).toBeUndefined();
  },
);

test("a line that comes to a box and one that leaves it share what both run on, and that is nothing side by side", () => {
  const [into, out] = drawn("m a:has, a b:not", "TB").lines;
  const level = levelOf(out);
  const found = pieces(drawn("m a:has, a b:not", "TB"));
  expect(found["m a"]).toEqual([0, expect.closeTo(level, 0)]);
  expect(found["a b"]).toEqual([expect.closeTo(level, 0), 0]);
  expect(lengthOf(into.through)).toBeGreaterThan(2 * level);
  for (const { edge } of drawn("m a:has, a b:not", "LR").lines)
    expect(edge.shared).toBeUndefined();
});

test("a graph without boxes has none", () => {
  for (const { edge } of drawn(MIXED, "LR", { type: "dot" }).lines)
    expect(edge.shared).toBeUndefined();
});

test("the plain look is that of the edges without a type", () => {
  const [{ edge }] = drawn(MIXED, "LR", { edge: { color: "#00a000" } }).lines;
  expect(edge.shared!.color).toEqual([0, 160, 0]);
});

test("lines have their own look all along where the plain one is not seen", () => {
  const clear = { color: "#00000000" };
  for (const { edge } of drawn(MIXED, "LR", { edge: clear }).lines)
    expect(edge.shared).toBeUndefined();
});

test("a line that is singled out or muted has its own look, or that of the muted, from end to end", () => {
  const [{ edge }] = drawn(MIXED, "LR").lines;
  const at = (state: object) =>
    DASHED.sharedSource(edge, { isHovered: false, muted: false, ...state });
  expect(at({})).toBeGreaterThan(0);
  for (const flag of ["isHovered", "pointed", "selected", "muted"])
    expect(at({ [flag]: true })).toBe(0);
});

test("when a box is dragged its line shares no more than the others still have", () => {
  const { graph } = drawn(MIXED, "LR");
  const shareOf = (target: string) =>
    graph
      .filterEdges((_, { edge }) => edge.target === target)
      .map((key) => graph.getEdgeAttribute(key, "shared")!.source)[0];
  const before = shareOf("c");
  const key = graph.findNode((_, { node }) => node.id === "c")!;
  const { x, y } = graph.getNodeAttributes(key);
  putNode(graph, key, { x: x + 400, y });
  expect(shareOf("c")).toBeGreaterThan(0);
  expect(shareOf("c")).toBeLessThan(before / 1.5);
});

test("when the styles change the lines share while they look different, and on a dark ground in its plain colour", () => {
  const { graph, sized } = drawn("m a:has, m b:not", "LR");
  const edges = graph.mapEdges((_, { edge }) => edge);
  const nodes = graph.mapNodes((_, { node }) => node);
  const seen = (edgeTypes: GraphStyle["edgeTypes"]) => {
    const graphStyle = { nodeTypes, edgeTypes };
    const styles = {
      ...resolveStyles({ nodes, edges }, { graphStyle }),
      sized,
    };
    restyle(graph, styles, { ground: "dark", share: 1, surface: [0, 0, 0] });
    return graph.mapEdges((_, { shared }) => shared?.color);
  };
  expect(seen({})).toEqual([undefined, undefined]);
  expect(seen(TYPES)).toEqual([
    [209, 213, 219],
    [209, 213, 219],
  ]);
});

test("when a layout puts all boxes elsewhere the pieces are reckoned anew", () => {
  const { graph, places } = drawn(MIXED, "LR");
  const wide = [...places].map(([id, { x, y }]) => [id, { x, y: 3 * y }]);
  const before = graph.mapEdges((_, { shared }) => shared!.source);
  putNodes(graph, new Map(wide as [string, { x: number; y: number }][]));
  const after = graph.mapEdges((_, { shared }) => shared!.source);
  expect(Math.min(...after)).toBeGreaterThan(0);
  expect(after).not.toEqual(before);
});
