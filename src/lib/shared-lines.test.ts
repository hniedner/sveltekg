// What lines of other looks have in common where they leave a box together, and that all else keeps its own look.
import { beforeAll, expect, test } from "vitest";
import { laid, type Scene } from "../../test/box-ranks.ts";
import { DASHED } from "./dashes.ts";
import { putNode } from "./graph.ts";
import { fetched } from "./layout/loaded.ts";
import type { EdgeStyle, GraphEdge, GraphStyle } from "./types.ts";

beforeAll(() => fetched("hierarchy"));

const nodeTypes = { box: { box: {} } };
const TYPES = {
  has: { color: "#0000d0" },
  may: { color: "#0000d0", line: "dashed" },
  not: { color: "#d00000" },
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

test("in one column lines of other looks are plain down to where each turns in", () => {
  const all = drawn(MIXED, "TB");
  const found = pieces(all);
  for (const { from, to, through } of all.lines)
    expect(found[`${from} ${to}`][0]).toBeCloseTo(
      lengthOf(through.slice(0, 3)),
      0,
    );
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

test.each(["m a:has, m b:has", "m a:has", "m a:has, a b:not"])(
  "lines that look alike, or leave a box alone, keep their look: %s",
  (edges) => {
    for (const direction of ["LR", "TB"] as const)
      for (const { edge } of drawn(edges, direction).lines)
        expect(edge.shared).toBeUndefined();
  },
);

test("a graph without boxes has none", () => {
  for (const { edge } of drawn(MIXED, "LR", { type: "dot" }).lines)
    expect(edge.shared).toBeUndefined();
});

test("the plain look is that of the edges without a type", () => {
  const [{ edge }] = drawn(MIXED, "LR", { edge: { color: "#00a000" } }).lines;
  expect(edge.shared!.color).toEqual([0, 160, 0]);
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
