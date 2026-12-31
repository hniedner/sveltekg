// Boxes on the overview map: each a rectangle to scale, and all of it inside of the map. Dots: minimap.test.ts
import { expect, test, vi } from "vitest";
import { isSame, paint, reachOf, wayOf, type Dot } from "./minimap.ts";

const MAP = { width: 160, height: 104 };
const box: Dot = { x: 40, y: 30, w: 20, h: 10, color: "#00ff00" };

test("the map has room for the corners of each box, and for the middle of each dot", () => {
  expect(reachOf([box, { x: 1, y: 2, color: "#000000" }])).toEqual([
    { x: 30, y: 25 },
    { x: 50, y: 35 },
    { x: 1, y: 2 },
  ]);
});

test("a box is painted as a rectangle to the scale of the map, in its colour", () => {
  const painted: unknown[] = [];
  const context = {
    fillStyle: "",
    scale: () => undefined,
    fillRect: (x: number, y: number, width: number, height: number) =>
      painted.push({ x, y, width, height, color: context.fillStyle }),
  };
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getContext").mockReturnValue(context as never);
  // One unit of the graph is one pixel of this map
  const corners = [
    { x: 0, y: 0 },
    { x: 140, y: 84 },
  ];
  paint(canvas, [box], wayOf(corners, MAP), MAP);
  expect(painted).toEqual([
    { x: 40, y: 59, width: 20, height: 10, color: "#00ff00" },
  ]);
});

test.each([
  ["width", { w: 30 }],
  ["height", { h: 30 }],
])("a box that has another %s makes another map", (_, other) => {
  expect(isSame([box], [{ ...box }])).toBe(true);
  expect(isSame([box], [{ ...box, ...other }])).toBe(false);
});
