// The radial layout in columns, of a graph that has grown: every neighbour keeps its side and its place in the column.
import { expect, test } from "vitest";
import type { GraphEdge } from "../types.ts";
import { Positions } from "./positions.ts";
import type { Places } from "./place.ts";
import {
  columns,
  data,
  idsOf,
  kind,
  NARROW,
  RANKS,
  seenAt,
  steps,
  WIDE,
} from "../../../test/column-graphs.ts";

// The places of the graph as it was, and then as it has grown
function grown(
  before: readonly GraphEdge[],
  after: readonly GraphEdge[],
  width: number,
): [Places, Places] {
  const positions = new Positions();
  positions.seen = () => seenAt(width);
  const places = [before, after].map((edges) => {
    positions.update(data(edges), "radial", RANKS);
    positions.settle(true);
    return new Map(positions.follow());
  });
  return [places[0], places[1]];
}

// A node that nothing leads to stands below all, in no column
const LOOSE: GraphEdge = { source: "loose", target: "loose", type: "is_a" };

const uneven = [
  ...kind("child", 2, { type: "is_a" }),
  ...kind("large", 12),
  ...kind("a", 4),
  ...kind("b", 2),
  ...kind("c", 1),
];

test.each([
  ["a wide view", WIDE],
  ["a narrow one", NARROW],
])(
  "in %s every neighbour stays where it was, also when the data are listed the other way round",
  (_, width) => {
    const [before, after] = grown(
      uneven,
      [...uneven].reverse().concat(LOOSE),
      width,
    );
    for (const { source } of uneven) {
      expect(after.get(source)!.x).toBeCloseTo(before.get(source)!.x, 3);
      expect(after.get(source)!.y).toBeCloseTo(before.get(source)!.y, 3);
    }
  },
);

test.each<[string, GraphEdge[]]>([
  [
    "where one of them has more on it",
    [
      ...kind("large", 6),
      ...kind("under", 5, { type: "is_a", under: "large5" }),
    ],
  ],
  ["where they are all alike", kind("large", 7)],
])(
  "a new neighbour of a kind that both columns share joins the one which has more of it, %s",
  (_, shared) => {
    const added = { source: "new", target: "m", type: "large" };
    const [before, after] = grown(shared, [...shared, added], WIDE);
    const own = (places: Places) =>
      columns(places).map((column) =>
        idsOf(column).filter((id) => !id.startsWith("under")),
      );
    const [left, right] = own(before);
    expect(left.length).not.toBe(right.length);
    const side = left.length > right.length ? 0 : 1;
    expect(own(after)[side]).toEqual([...own(before)[side], "new"]);
  },
);

test("a kind that is new gets rows of its own, and those that stood keep their side", () => {
  const before = [...kind("a", 3), ...kind("b", 2)];
  const [was, is] = grown(before, [...before, ...kind("new", 3)], WIDE);
  const ids = idsOf(columns(is).flat());
  expect(ids).toEqual(expect.arrayContaining(["new0", "new1", "new2"]));
  for (const { source } of before)
    expect(Math.sign(is.get(source)!.x)).toBe(Math.sign(was.get(source)!.x));
});

test("in a single column, a large new kind has a gap between it and those that stood", () => {
  const before = [...kind("a", 3), ...kind("b", 2)];
  const [, after] = grown(before, [...before, ...kind("new", 12)], NARROW);
  const [, only] = columns(after);
  const changes = only
    .slice(1)
    .flatMap(({ id }, i) => (id[0] === only[i].id[0] ? [] : [steps(only)[i]]));
  expect(changes.length).toBeGreaterThan(0);
  expect(changes.filter((step) => step <= 1)).toEqual([]);
});
