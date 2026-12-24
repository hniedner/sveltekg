// The lines of the radial layout in one column: down from each node to those under it, all others beside the rows.
import { expect, test } from "vitest";
import { along, drawNarrow, edgesOf, ids } from "../../../test/radial-draws.ts";

const RADIUS = 10;

// Under the middle some with nodes of their own, some that it uses, and two ranks above it
const TREE = [
  ...ids("child", 9).map((id) => `${id}>middle`),
  ...ids("used", 4).map((id) => `middle>${id}:uses`),
  ...["deep>child0", "child1>seen:uses"],
  ...["middle>parent", "middle>second", "parent>root"],
  // Said once more from above
  "parent>middle:uses",
];

test.each([0, 30, 75])(
  "a line of the tree goes down at its upper node's place and turns to the lower one only next to it, with %i neighbours more",
  (more) => {
    const { runs, parents, sizes } = drawNarrow(
      edgesOf(...TREE, ...ids("more", more).map((id) => `${id}>middle`)),
    );
    const tree = runs.filter(
      ({ source, target }) =>
        parents!.get(source) === target || parents!.get(target) === source,
    );
    expect(tree.length).toBeGreaterThan(12 + more);
    for (const { source, line, a, b, on, target } of tree) {
      // The drawing is told that the straight parts run up and down
      expect(line).toMatchObject({ along: "y" });
      for (const [end, node] of [
        [on(0), a],
        [on(1), b],
      ] as const) {
        expect(end.x).toBeCloseTo(node.x);
        expect(end.y).toBeCloseTo(node.y);
      }
      const isUp = parents!.get(source) === target;
      const [low, high] = isUp ? [a, b] : [b, a];
      const points = along(on);
      const aboveMiddle = low.y <= 0 && high.y > 0;
      // Into the middle from above it comes straight down on it, over its name
      if (aboveMiddle) {
        for (const { x, y } of points)
          if (y < 5 * sizes!.scale) expect(x).toBeCloseTo(low.x, 0);
      } else
        for (const { x, y } of points)
          if (y > low.y + sizes!.row) expect(x).toBeCloseTo(high.x);
      // And it turns somewhere on the way, not at its end
      const turning = points.filter(
        ({ x }) => Math.abs(x - low.x) > 0.5 && Math.abs(x - high.x) > 0.5,
      );
      if (Math.abs(high.x - low.x) > 5)
        expect(turning.length).toBeGreaterThan(0);
    }
  },
);

// Nine neighbours, and a further link between each two of them, from the upper or from the lower one
const linked = (count: number) => {
  const all = ids("n", count);
  return edgesOf(
    ...all.map((id) => `${id}>middle`),
    ...all.flatMap((a, i) =>
      all.slice(i + 1).map((b, j) => (j % 2 ? `${a}>${b}` : `${b}>${a}`)),
    ),
  );
};

test.each([6, 9, 30])(
  "of %i neighbours a further link is straight to the next, passes a row beside it, and goes round many rows at the left of all",
  (count) => {
    const { runs, sizes } = drawNarrow(linked(count));
    const { row, scale } = sizes!;
    const further = runs.filter(({ target }) => target !== "middle");
    const left = Math.min(...runs.flatMap(({ a, b }) => [a.x, b.x]));
    const rounds: { at: number; low: number; high: number }[] = [];
    for (const { line, a, b, on } of further) {
      const high = Math.abs(a.y - b.y) / row;
      const points = along(on);
      const furthest = Math.min(...points.map(({ x }) => x));
      const isRound = furthest < left - RADIUS;
      if (high < 1.05) expect(line).toEqual({ bend: 0 });
      else if (high < 2.2) {
        expect(isRound).toBe(false);
        expect(furthest).toBeLessThan(Math.min(a.x, b.x) - 0.5);
        expect(furthest).toBeGreaterThan(Math.min(a.x, b.x) - 4 * RADIUS);
      } else if (high > 4) {
        expect(isRound).toBe(true);
      }
      if (isRound) {
        const off = [on(0), on(1)].map((end, i) =>
          Math.hypot(end.x - [a, b][i].x, end.y - [a, b][i].y),
        );
        expect(Math.max(...off)).toBeCloseTo(0);
        // All of them together take the width of a few dots
        expect(furthest).toBeGreaterThan(left - 6 * RADIUS * scale);
        // Out, down or up, and back at the same height as its end
        for (const { x, y } of points)
          if (x > furthest + 0.001)
            expect(Math.min(Math.abs(y - a.y), Math.abs(y - b.y))).toBeCloseTo(
              0,
            );
        rounds.push({
          at: furthest,
          low: Math.min(a.y, b.y),
          high: Math.max(a.y, b.y),
        });
      }
    }
    expect(rounds.length).toBeGreaterThanOrEqual(count);
    // Those that pass the same rows run beside each other, not on each other: to be told
    // apart where they are few
    const apart = count < 10 ? 0.5 : 0.001;
    const onEachOther = rounds.filter((one, i) =>
      rounds
        .slice(i + 1)
        .some(
          (other) =>
            Math.abs(one.at - other.at) < apart &&
            one.low < other.high - 0.001 &&
            other.low < one.high - 0.001,
        ),
    );
    expect(onEachOther).toEqual([]);
  },
);

test("two lines that go round keep apart, but near each other", () => {
  const { runs, sizes } = drawNarrow(
    edgesOf(...ids("n", 9).map((id) => `${id}>middle`), "n0>n8", "n1>n7"),
  );
  const [outer, inner] = runs
    .slice(-2)
    .map(({ on }) => Math.min(...along(on).map(({ x }) => x)));
  const apart = Math.abs(outer - inner) / sizes!.scale;
  expect(apart).toBeGreaterThan(2);
  expect(apart).toBeLessThan(2 * RADIUS);
});

// A link over one row, between nodes of different places beside the column
test.each([
  ["a rank above the middle to the next but one", ["up0>up2"], []],
  ["a node to one that stands a step further out", [], ["deep>child3"]],
])(
  "from %s it passes the row between at the left, not far",
  (_, above, beside) => {
    const { runs } = drawNarrow(
      edgesOf(
        ...["middle>up0", "up0>up1", "up1>up2"],
        ...ids("child", 4).map((id) => `${id}>middle`),
        "deep>child1",
        ...above,
        ...beside,
      ),
    );
    const { a, b, on } = runs.at(-1)!;
    const furthest = Math.min(...along(on).map(({ x }) => x));
    expect(furthest).toBeLessThan(Math.min(a.x, b.x) - 0.5);
    expect(furthest).toBeGreaterThan(Math.min(a.x, b.x) - 4 * RADIUS);
  },
);
