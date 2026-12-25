// The radial layout in one column, in a view 390 wide and 480 high: what it leaves free at the top, under which the view's
// buttons are, and at the left, where lines go round others.
import { expect, test } from "vitest";
import type { GraphEdge } from "../types.ts";
import { arrange, type Arranged } from "./layout.ts";
import { pointOn } from "./line.ts";

const HIGH = 480;

// What `middle` ranks under: the first name, at the top
const ABOVE = { source: "middle", target: "root", type: "is_a" };

// `middle` with so many children that have names so long, and more edges between these
function narrow(
  count: number,
  { first = 6, child = 6, letters = 1, more = [] as GraphEdge[] } = {},
): Arranged & { readonly edges: readonly GraphEdge[] } {
  const ids = Array.from({ length: count }, (_, i) => `c${i}`);
  const edges = [
    ...ids.map((source) => ({ source, target: "middle", type: "is_a" })),
    ABOVE,
    ...more,
  ];
  const nodes = ["root", "middle", ...ids].map((id) => ({
    id,
    label: "x".repeat(id === "root" ? first : child),
  }));
  const seen = {
    width: (text: string) => 6 * text.length,
    line: 16,
    view: { width: 390, height: HIGH },
    letters,
  };
  const options = { center: ["middle"] };
  return { ...arrange({ nodes, edges }, "radial", options, seen), edges };
}

// The whole picture stands in the middle of the view, smaller where it would come nearer than 30 pixels to the edge. The
// first name's node is its highest
function freeAbove(count: number, names: Parameters<typeof narrow>[1]) {
  const all = [...narrow(count, names).places.values()].map(({ y }) => y);
  return (HIGH - Math.min(420, Math.max(...all) - Math.min(...all))) / 2;
}

test.each([10, 20, 21])(
  "with %i children, rows that have room to spare, the first stands below the buttons",
  (count) => {
    expect(freeAbove(count, {})).toBeGreaterThanOrEqual(48);
  },
);

// Where the letters may be a little smaller, twenty rows are more than a view holds at full size
test.each([
  ["a long first name, which would run under the buttons", 30, 22, true],
  ["a short first name", 10, 22, false],
  ["a first name that a wider one below it keeps from them", 34, 40, false],
])("in a full view, %s", (_, first, child, isBelow) => {
  const free = freeAbove(20, { first, child, letters: 0.85 });
  expect(free > 48).toBe(isBelow);
});

test("lines round the column that have no row in common go round at the same distance", () => {
  const second = (from: number, to: number) => ({
    source: `c${from}`,
    target: `c${to}`,
    type: "is_a",
  });
  const more = [second(4, 0), second(11, 7)];
  const { places, lines, edges } = narrow(12, { more });
  const leftmost = more.map((edge) => {
    const line = lines![edges.indexOf(edge)];
    const [a, b] = [places.get(edge.source)!, places.get(edge.target)!];
    return Math.min(
      ...Array.from(
        { length: 21 },
        (_, i) => pointOn(line, a, b, i / 20).x - Math.min(a.x, b.x),
      ),
    );
  });
  expect(leftmost[0]).toBeLessThan(-10);
  expect(leftmost[1]).toBeCloseTo(leftmost[0]);
});
