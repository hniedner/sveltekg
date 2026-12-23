// How the graph lies in the overview map. What is seen and pressed there: site/browser/map.spec.ts
import { render } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { GraphMinimap } from "./index.ts";
import { isSame, wayOf, type Dot } from "./minimap.ts";

const MAP = { width: 160, height: 104 };
const dot = (x: number, y: number, color = "#000000"): Dot => ({ x, y, color });

test.each<[string, Dot[]]>([
  ["many nodes", [dot(-300, 5), dot(400, 90), dot(20, -60)]],
  ["a row", [dot(0, 3), dot(1, 3)]],
  ["a column", [dot(3, 0), dot(3, 1e6)]],
  ["one node", [dot(7, -7)]],
  ["nodes on one place", [dot(7, -7), dot(7, -7)]],
])(
  "%s are all inside the map, and a place on it leads back to the graph",
  (_, dots) => {
    const { to, from } = wayOf(dots, MAP);
    for (const at of dots) {
      const { x, y } = to(at);
      expect(x >= 4 && x <= 156 && y >= 4 && y <= 100).toBe(true);
      const back = from({ x, y });
      expect(back.x).toBeCloseTo(at.x, 4);
      expect(back.y).toBeCloseTo(at.y, 4);
    }
  },
);

test("upwards in the graph is upwards on the map", () => {
  const { to } = wayOf([dot(0, 0), dot(0, 10)], MAP);
  expect(to(dot(0, 10)).y).toBeLessThan(to(dot(0, 0)).y);
});

test("a map without a size, as in an element that is hidden, still has finite places", () => {
  const { to, from } = wayOf([dot(0, 0), dot(5, 5)], { width: 0, height: 0 });
  const all = [to(dot(5, 5)), from({ x: 1, y: 1 })].flatMap(({ x, y }) => [
    x,
    y,
  ]);
  expect(all.every(Number.isFinite)).toBe(true);
});

test("nodes are the same until one has moved, has another colour, is gone or is new", () => {
  const dots = [dot(0, 0), dot(1, 1)];
  expect(isSame(dots, [dot(0, 0), dot(1, 1)])).toBe(true);
  for (const other of [
    [dot(0, 0), dot(1, 2)],
    [dot(0, 0), dot(1, 1, "#ff0000")],
    [dot(0, 0)],
    [...dots, dot(2, 2)],
  ])
    expect(isSame(dots, other)).toBe(false);
});

test("outside of a graph the map says where it belongs", () => {
  expect(() => render(GraphMinimap)).toThrow(/GraphMinimap.*GraphView/);
});
