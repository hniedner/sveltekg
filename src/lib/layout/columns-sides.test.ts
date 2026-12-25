// The radial layout in columns: which neighbours of the middle stand at which side, and how high.
import { expect, test } from "vitest";
import type { GraphEdge } from "../types.ts";
import {
  columns,
  idsOf,
  kind,
  NARROW,
  placesOf,
  WIDE,
} from "../../../test/column-graphs.ts";

test.each([
  ["two", ["p", "q"], [5, 1]],
  ["three", ["p", "q", "r"], [4, 1, 1]],
  ["four", ["p", "q", "r", "s"], [1, 1, 4, 4]],
])(
  "with %s nodes in the middle each one's neighbours stand at its side, the first half of them at the left",
  (_, center, counts) => {
    const edges = center.flatMap((under, i) =>
      kind(`of-${under}-`, counts[i], { type: "uses", under }),
    );
    const places = placesOf(edges, WIDE, { center, hierarchyTypes: ["is_a"] });
    const wrong = edges.filter(({ source, target }) => {
      const isLeft = center.indexOf(target) < center.length / 2;
      return places.get(source)!.x < 0 !== isLeft;
    });
    expect(wrong).toEqual([]);
  },
);

test("of the kinds at one side that belong to different nodes of the middle, the larger stands higher", () => {
  const edges = [
    ...kind("few", 2, { under: "p" }),
    ...kind("many", 4, { under: "p" }),
    ...kind("other", 1, { under: "q" }),
  ];
  const [left] = columns(
    placesOf(edges, WIDE, { center: ["p", "q"], hierarchyTypes: ["is_a"] }),
    ["p", "q"],
  );
  expect(idsOf(left)).toEqual(
    ["many", "few"].flatMap((name) =>
      edges.map(({ source }) => source).filter((id) => id.startsWith(name)),
    ),
  );
});

test.each([
  ["a few", 2, [7, 3, 2]],
  ["more than any other kind", 4, [3, 2]],
])(
  "%s that rank below the middle stand at the left, under the other kinds there",
  (_, children, others) => {
    const edges = [
      ...kind("child", children, { type: "is_a" }),
      ...others.flatMap((count, i) => kind(`other${i}-`, count)),
    ];
    const [left, right] = columns(placesOf(edges));
    expect(idsOf(left).slice(-children)).toEqual(
      edges.slice(0, children).map(({ source }) => source),
    );
    expect(idsOf(right).filter((id) => id.startsWith("child"))).toEqual([]);
  },
);

test("where all the neighbours rank below the middle they stand at both sides", () => {
  const edges = [...kind("is_a", 3), ...kind("part_of", 3)];
  const both = columns(placesOf(edges, WIDE, { center: ["m"] }));
  expect(both.map((column) => column.length)).toEqual([3, 3]);
});

test.each<[string, GraphEdge[]]>([
  [
    "in any order in the data",
    [...kind("a", 2), ...kind("b", 3), ...kind("c", 6)],
  ],
  [
    "with a small one below the middle",
    [
      ...kind("child", 2, { type: "is_a" }),
      ...kind("a", 5),
      ...kind("b", 4),
      ...kind("c", 3),
    ],
  ],
])(
  "kinds %s are shared out so that neither column is much longer",
  (_, edges) => {
    const [left, right] = columns(placesOf(edges));
    expect(Math.abs(left.length - right.length)).toBeLessThanOrEqual(2);
  },
);

test.each<[string, number, GraphEdge[]]>([
  ["of 7 alone", 7, []],
  ["of 8 alone", 8, []],
  ["of 20 with two small ones", 20, [...kind("a", 3), ...kind("b", 2)]],
  [
    "of 9 with one below the middle",
    9,
    [...kind("child", 2, { type: "is_a" })],
  ],
])(
  "a kind %s, larger than the others together, is read down the left column and on down the right one",
  (_, count, others) => {
    const large = kind("large", count);
    const [left, right] = columns(placesOf([...others, ...large]));
    const read = idsOf([...left, ...right]);
    const first = read.indexOf("large0");
    expect(read.slice(first, first + count)).toEqual(
      large.map(({ source }) => source),
    );
    const ofLarge = [left, right].map(
      (column) => idsOf(column).filter((id) => id.startsWith("large")).length,
    );
    expect(Math.abs(ofLarge[0] - ofLarge[1])).toBeLessThanOrEqual(3);
  },
);

const under = (count: number, parent: string) =>
  kind(`${parent}-`, count, { type: "is_a", under: parent });

test.each<[string, GraphEdge[]]>([
  ["of unequal length", [...kind("a", 7), ...kind("b", 2)]],
  [
    "that begin with one node and with several",
    [...kind("a", 4), ...kind("b", 1)],
  ],
  [
    "beside a neighbour with more on it than all else",
    [...kind("big", 1), ...under(30, "big0"), ...kind("a", 3), ...kind("b", 2)],
  ],
])("columns %s are level about the middle", (_, edges) => {
  const [left, right] = columns(placesOf(edges)).map((column) => {
    // Those on a neighbour stand in its block
    return (column[0].y + column.at(-1)!.y) / 2;
  });
  expect(left).toBeCloseTo(right, 3);
});

test("a narrow view reads in one column what a wide one reads down both, a shared kind with it", () => {
  const edges = [...kind("large", 9), ...kind("a", 3)];
  const [wide, narrow] = [WIDE, NARROW].map((width) =>
    columns(placesOf(edges, width)).flatMap(idsOf),
  );
  expect(narrow).toEqual(wide);
});

test.each([7, 9, 13])(
  "%i neighbours of one kind are shared by two columns that differ by one row at most",
  (count) => {
    const [left, right] = columns(placesOf(kind("a", count)));
    expect(left.length + right.length).toBe(count);
    expect(Math.abs(left.length - right.length)).toBeLessThanOrEqual(1);
  },
);
