// The radial layout in columns: the rows of a column, the gaps between kinds and families, and where children stand.
import { expect, test } from "vitest";
import type { GraphEdge } from "../types.ts";
import {
  columns,
  idsOf,
  kind,
  NARROW,
  placesOf,
  steps,
  WIDE,
} from "../../../test/column-graphs.ts";

const kindOf = (id: string) => id.replace(/\d+$/, "");

test.each([
  ["a wide view", WIDE],
  ["a narrow one", NARROW],
])(
  "in %s the nodes of a kind are evenly spaced, with a gap before the next kind, a smaller one before a kind of one node",
  (_, width) => {
    const edges = [
      ...kind("large", 12),
      ...kind("a", 3),
      ...kind("one", 1),
      ...kind("child", 2, { type: "is_a" }),
    ];
    const count = (id: string) =>
      edges.filter(({ source }) => kindOf(source) === kindOf(id)).length;
    const gaps = {
      inside: [] as number[],
      one: [] as number[],
      several: [] as number[],
    };
    for (const column of columns(placesOf(edges, width)))
      steps(column).forEach((step, i) => {
        const [last, next] = [column[i].id, column[i + 1].id];
        if (kindOf(last) === kindOf(next)) gaps.inside.push(step);
        else gaps[count(next) > 1 ? "several" : "one"].push(step);
      });
    // A row is the least step there is
    expect(new Set(gaps.inside)).toEqual(new Set([1]));
    expect(Math.min(...gaps.one)).toBeGreaterThan(1);
    expect(Math.min(...gaps.several)).toBeGreaterThan(Math.max(...gaps.one));
  },
);

test("in one column a kind with more nodes than all others together is set off from those before and after it", () => {
  const edges = [...kind("large", 20), ...kind("a", 3), ...kind("b", 4)];
  const [left, right] = columns(placesOf(edges, NARROW));
  const rows = left.length > 0 ? left : right;
  const kinds = rows.map(({ id }) => kindOf(id));
  const between = steps(rows).filter((_, i) => kinds[i] !== kinds[i + 1]);
  // The large kind has another before it and another after it, and is not broken up
  expect(between).toHaveLength(2);
  expect(kinds.indexOf("large")).toBeGreaterThan(0);
  expect(Math.min(...between)).toBeGreaterThan(1);
});

/** Each of these has two that hang on it */
const families = (name: string, count: number): GraphEdge[] => [
  ...kind(name, count),
  ...Array.from({ length: count }, (_, i) =>
    kind(`${name}${i}-`, 2, { type: "is_a", under: `${name}${i}` }),
  ).flat(),
];

test("in a small graph, children stand above their parent in the upper half of a column and below it in the lower half, in the order of the data, with each family apart", () => {
  const both = columns(placesOf([...families("a", 2), ...families("b", 2)]));
  for (const column of both) {
    const name = column[0].id[0];
    expect(idsOf(column)).toEqual(
      [
        ["0-0", "0-1", "0"],
        ["1", "1-0", "1-1"],
      ]
        .flat()
        .map((end) => name + end),
    );
    const [a, b, between, c, d] = steps(column);
    expect([a, b, c, d]).toEqual([1, 1, 1, 1]);
    expect(between).toBeGreaterThan(1);
  }
});

test("in a small graph a kind of families stands as far below the kind before it as a kind of one node does", () => {
  // The two small kinds share a column, at whichever side
  const shared = (edges: GraphEdge[]) =>
    columns(placesOf(edges)).find((column) => column[0].id[0] !== "a")!;
  const [first, second] = [
    shared([...families("a", 2), ...families("b", 1), ...families("c", 1)]),
    shared([...kind("a", 6), ...kind("b", 3), ...kind("c", 1)]),
  ];
  expect(steps(first)[2]).toBeCloseTo(steps(second)[2]);
});

test("in columns of twelve rows each family stands apart, where its parent's name has room", () => {
  const both = columns(placesOf([...families("a", 4), ...families("b", 4)]));
  for (const column of both) {
    expect(column).toHaveLength(12);
    // Before each family but the first
    expect(steps(column).filter((step) => step > 1)).toHaveLength(3);
  }
});

test("in a large graph families of one kind follow each other without a gap", () => {
  const both = columns(placesOf([...families("a", 10), ...families("b", 10)]));
  for (const column of both)
    expect(new Set(steps(column))).toEqual(new Set([1]));
});

test("in a single column children stand below their parent, and families of one kind follow each other without a gap", () => {
  // Narrower still, so that one column is beyond doubt
  const [left, only] = columns(placesOf(families("a", 2), 320));
  expect(left).toEqual([]);
  expect(idsOf(only)).toEqual(["a0", "a0-0", "a0-1", "a1", "a1-0", "a1-1"]);
  expect(new Set(steps(only))).toEqual(new Set([1]));
});
