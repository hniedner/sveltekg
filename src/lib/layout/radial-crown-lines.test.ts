// What stands above the middle of two columns, and the lines that leave the middle for them below it.
import { expect, test } from "vitest";
import { along, draw, edgesOf, ids, WIDE } from "../../../test/radial-draws.ts";

// So many nodes that the middle ranks under, and so many under it
const between = (parents: number, children: number) =>
  draw(
    edgesOf(
      ...ids("up", parents).map((id) => `middle>${id}`),
      ...ids("child", children).map((id) => `${id}>middle`),
    ),
    WIDE,
    ["middle"],
    (id) => (id === "middle" ? "middle" : `a name of twenty five ${id}`),
  );

test.each([4, 8])(
  "%i nodes above the middle stand above the lines to thirty neighbours",
  (parents) => {
    const { at, runs } = between(parents, 30);
    const points = runs
      .filter(({ source }) => source.startsWith("child"))
      .flatMap(({ on }) => along(on, 299));
    for (const { x, y } of ids("up", parents).map(at)) {
      const under = points.filter((point) => Math.abs(point.x - x) < 5);
      for (const point of under) expect(y).toBeGreaterThan(point.y);
    }
  },
);

test("two nodes above the middle stand no higher over many neighbours than over two", () => {
  const [few, many] = [2, 30].map((count) => between(2, count).at("up0").y);
  expect(many).toBeCloseTo(few);
});

test("a single chain above the middle is drawn in straight lines, however close the rows beside it are", () => {
  const { runs } = draw(
    edgesOf(
      "middle>parent",
      "parent>root",
      ...ids("child", 30).map((id) => `${id}>middle`),
    ),
  );
  for (const { a, b, on } of runs.slice(0, 2))
    for (const { x, y } of along(on, 9)) {
      expect(x).toBeCloseTo(a.x);
      expect((y - a.y) * (y - b.y)).toBeLessThan(0);
    }
});
