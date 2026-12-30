// The names in views closer than the whole graph, where lines run through many of the places that the layout has kept for
// names.
import { expect, test } from "vitest";
import { wholeView } from "../../test/whole-view.ts";

// Made-up packages, each of which needs two of those before it
const nodes = Array.from({ length: 150 }, (_, i) => ({
  id: `p${i}`,
  label: `Package number ${i}`,
}));
const edges = nodes.flatMap(({ id }, i) =>
  [0, 97]
    .slice(0, i)
    .map((more) => (Math.imul(i + more, 2654435761) >>> 0) % i)
    .map((to) => ({ source: id, target: `p${to}` })),
);
const seen = (width: number, height: number) =>
  wholeView({ nodes, edges }, { layout: "hierarchy", view: { width, height } });

type Seen = ReturnType<typeof seen>;
type Line = ReturnType<Seen["lines"]>[number];
type Name = ReturnType<Seen["names"]>[number];

// Whether a line runs through the box of a name, looked at from pixel to pixel where the two are near each other
const runsUnder = ({ x, y, width, height }: Name, { through }: Line) => {
  const isIn = (across: number, down: number) =>
    across > x && across < x + width && down > y && down < y + height;
  return through.slice(1).some((to, i) => {
    const from = through[i];
    const isAway =
      Math.max(from.x, to.x) < x ||
      Math.min(from.x, to.x) > x + width ||
      Math.max(from.y, to.y) < y ||
      Math.min(from.y, to.y) > y + height;
    if (isAway) return false;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const steps = Math.ceil(Math.hypot(dx, dy)) || 1;
    return Array.from({ length: steps + 1 }, (_, k) => k / steps).some(
      (share) => isIn(from.x + share * dx, from.y + share * dy),
    );
  });
};

test("three times as close as the whole graph two of three names have come", () => {
  expect(seen(1066, 384).names(3).length).toBeGreaterThan(100);
});

test.each([3, 5])(
  "%i times as close no name lies over more than three lines",
  (closer) => {
    const it = seen(1066, 384);
    const lines = it.lines(closer);
    const over = it
      .names(closer)
      .map((name) => lines.filter((line) => runsUnder(name, line)).length);
    expect(Math.max(...over)).toBeGreaterThan(0);
    expect(Math.max(...over)).toBeLessThanOrEqual(3);
  },
);

test("in a narrow view, where all names stand in one column, they wait for their place in it", () => {
  const it = seen(390, 700);
  // Asked for as a zoom goes, for a name keeps the place that it got first
  const names = [2.5, 3, 3.5, 4].map((closer) => it.names(closer)).at(-1)!;
  expect(names).toHaveLength(150);
  expect(names.filter(({ side }) => !side.startsWith("right"))).toEqual([]);
});

test("names that a part over the whole view keeps out have come as soon as the view is a little closer", () => {
  const near = Array.from({ length: 6 }, (_, i) => `Neighbour ${i}`);
  const star = {
    nodes: ["Middle", ...near].map((label) => ({ id: label, label })),
    edges: near.map((source) => ({ source, target: "Middle" })),
  };
  const view = { width: 800, height: 400 };
  const covers = [{ x: 420, y: 0, width: 380, height: 400 }];
  const it = wholeView(star, { layout: "radial", view, covers });
  expect(it.names(1).length).toBeLessThan(7);
  expect(it.names(1.02)).toHaveLength(7);
});
