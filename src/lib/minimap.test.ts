// How the graph lies in the overview map. What is seen and pressed there: site/browser/map.spec.ts
import { render } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { GraphMinimap } from "./index.ts";
import { isSame, isSameWay, paint, wayOf, type Dot } from "./minimap.ts";

const MAP = { width: 160, height: 104 };
const dot = (x: number, y: number, color = "#000000"): Dot => ({ x, y, color });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

test.each([
  ["wide", 140, 1],
  ["high", 1, 84],
  ["as wide as high", 84, 84],
])(
  "a graph that is %s reaches from margin to margin, however long its units are",
  (_, width, height) => {
    for (const unit of [1e-4, 1, 1e4]) {
      const ends = [dot(0, 0), dot(width * unit, height * unit)];
      const { to } = wayOf(ends, MAP);
      const [from, end] = ends.map(to);
      expect(end.x - from.x).toBeCloseTo(width, 6);
      expect(from.y - end.y).toBeCloseTo(height, 6);
    }
  },
);

// A canvas that keeps what is filled, in the screen's own pixels
function sheet() {
  const canvas = document.createElement("canvas");
  const filled: unknown[] = [];
  let scale = 1;
  let path: unknown[] = [];
  const context = {
    fillStyle: "",
    scale: (by: number) => (scale *= by),
    beginPath: () => (path = []),
    arc: (x: number, y: number, radius: number, from: number, to: number) =>
      path.push({
        x: x * scale,
        y: y * scale,
        radius: radius * scale,
        isRound: Math.abs(to - from) >= 2 * Math.PI,
      }),
    fill: () =>
      filled.push(
        ...path.map((shape) => ({
          ...(shape as object),
          color: context.fillStyle,
        })),
      ),
  };
  vi.spyOn(canvas, "getContext").mockImplementation(((kind: string) =>
    kind === "2d" ? context : null) as never);
  return { canvas, filled };
}

test.each([1, 2, 1.5])(
  "with %d pixels of the screen to one of the page each node is painted sharp, once, round and in its colour",
  (ratio) => {
    vi.stubGlobal("devicePixelRatio", ratio);
    const { canvas, filled } = sheet();
    const dots = [dot(0, 0, "#ff0000"), dot(140, 84, "#0000ff")];
    paint(canvas, dots, wayOf(dots, MAP), MAP);
    expect(canvas).toMatchObject({ width: 160 * ratio, height: 104 * ratio });
    expect(filled).toMatchObject([
      { x: 10 * ratio, y: 94 * ratio, isRound: true, color: "#ff0000" },
      { x: 150 * ratio, y: 10 * ratio, isRound: true, color: "#0000ff" },
    ]);
  },
);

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
    [dot(0, 0), dot(2, 1)],
    [dot(0, 0), dot(1, 1, "#ff0000")],
    [dot(0, 0)],
    [...dots, dot(2, 2)],
  ])
    expect(isSame(dots, other)).toBe(false);
});

test("outside of a graph the map says where it belongs", () => {
  expect(() => render(GraphMinimap)).toThrow(/GraphMinimap.*GraphView/);
});

function scaled(by: number, down = 0) {
  const corners = [dot(0, 0), dot(140, 84)];
  const corner = wayOf(corners, MAP).from({ x: 0, y: 0 });
  return wayOf(
    corners.map(({ x, y }) =>
      dot(
        corner.x + by * (x - corner.x),
        corner.y + by * (y - corner.y) + down,
      ),
    ),
    MAP,
  );
}

test("the graph lies the same way in the map until it has another scale or another place, also along one side only", () => {
  expect(isSameWay(scaled(1), scaled(1))).toBe(true);
  // The place at the top left of the map stays
  expect(isSameWay(scaled(1), scaled(2))).toBe(false);
  expect(isSameWay(scaled(1), scaled(1, 5))).toBe(false);
  // Nothing has been painted yet
  expect(isSameWay(undefined, scaled(1))).toBe(false);
});
