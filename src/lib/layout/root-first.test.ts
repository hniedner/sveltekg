import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import { drawHierarchy, type DrawnHierarchy } from "./hierarchy.ts";
import { pointOn } from "./line.ts";

// A second parent, one two ranks up, leaves by two relations, two of one rank that are joined, and a cycle
const CHILD_TO_PARENT = graph(
  "top a b c a1 a2 a3 b1 b2 c1 far r",
  "a>top:is_a b>top:is_a c>top:is_a a1>a:is_a a2>a:is_a a3>a:is_a a3>b:is_a b1>b:is_a b2>b:is_a c1>c:is_a c1>top:is_a far>c1:is_a top>far:is_a r>a:part a1>b1:near",
);
const turned = (data: GraphData): GraphData => ({
  ...data,
  edges: data.edges.map((edge) => ({
    ...edge,
    source: edge.target,
    target: edge.source,
  })),
});
const PARENT_TO_CHILD = turned(CHILD_TO_PARENT);

const drawIn = (
  data: GraphData,
  direction: "BT" | "TB" | "RL" | "LR",
  width = 1280,
  before?: DrawnHierarchy["places"],
) =>
  drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction },
    {
      width: (text) => 6.6 * text.length,
      line: 16,
      view: { width, height: 480 },
    },
    before,
  );

// Points along each edge as it is seen: from its later to its earlier end, where it is turned
const seenLines = (
  { edges }: GraphData,
  { places, lines }: DrawnHierarchy,
  isTurned: boolean,
) =>
  edges.map(({ source, target }, index) =>
    [0, 0.1, 0.3, 0.5, 0.8, 1].map((share) => {
      const at = isTurned ? 1 - share : share;
      const ends = [places.get(source)!, places.get(target)!] as const;
      const { x, y } = pointOn(lines[index], ...ends, at);
      return [Math.round(x * 1000), Math.round(y * 1000)].map((n) => n + 0);
    }),
  );

test.each([
  ["TB", "BT", 1280],
  ["LR", "RL", 1280],
  ["TB", "BT", 120],
] as const)(
  "with edges from parent to child %s is the picture of %s with edges from child to parent, %d wide",
  (down, up, width) => {
    const it = drawIn(PARENT_TO_CHILD, down, width);
    const other = drawIn(CHILD_TO_PARENT, up, width);
    expect(it.places).toEqual(other.places);
    expect(it.parents).toEqual(other.parents);
    expect(it.names).toEqual(other.names);
    expect(it.apart).toBe(other.apart);
    expect(seenLines(PARENT_TO_CHILD, it, true)).toEqual(
      seenLines(CHILD_TO_PARENT, other, false),
    );
    expect(it.direction).toBe(down);
  },
);

test.each([
  ["TB", 1280],
  ["LR", 1280],
  ["TB", 120],
] as const)(
  "direction %s in %d: drawn anew from where it stood it stays as it is",
  (direction, width) => {
    const { places } = drawIn(PARENT_TO_CHILD, direction, width);
    expect(drawIn(PARENT_TO_CHILD, direction, width, places).places).toEqual(
      places,
    );
  },
);
