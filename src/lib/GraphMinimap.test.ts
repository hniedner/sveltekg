// When the overview map paints, and where a press on it sends the view, over a drawing that only says where its nodes are.
// Its pixels and a real pointer: site/browser/map.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import OverHost from "../../test/OverHost.svelte";
import type { Drawing } from "./drawing-types.ts";
import type { Place } from "./layout/place.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import type { Dot } from "./minimap.ts";

let resize = () => {};
let painted: string[] = [];

beforeEach(() => {
  painted = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(listener: () => void) {
        resize = listener;
      }
      observe = () => undefined;
      disconnect = () => (resize = () => {});
    },
  );
  const context = {
    fillStyle: "",
    scale: () => undefined,
    beginPath: () => undefined,
    arc: () => undefined,
    fill: () => painted.push(context.fillStyle),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as WebGL2RenderingContext,
  );
  // jsdom lays nothing out
  for (const [side, size] of [
    ["clientWidth", 160],
    ["clientHeight", 104],
  ] as const)
    vi.spyOn(HTMLElement.prototype, side, "get").mockReturnValue(size);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const RED = "#ff0000";
const BLUE = "#0000ff";
const TWO: Dot[] = [
  { x: 0, y: 0, color: RED },
  { x: 100, y: 0, color: BLUE },
];

function shown(dots = TWO) {
  let now = dots;
  let corners: [Place, Place] = [
    { x: 0, y: 10 },
    { x: 50, y: -10 },
  ];
  let draw = () => {};
  const center = vi.fn();
  const drawing = {
    dots: () => now,
    corners: () => corners,
    center,
    onDrawn: (listener: () => void) => {
      draw = listener;
      return () => (draw = () => {});
    },
  } as unknown as Drawing;
  const over = { drawing: () => drawing, words: () => DEFAULT_MESSAGES };
  const view = render(OverHost, { over });
  const map = screen.getByRole("img", { name: DEFAULT_MESSAGES.overview });
  resize();
  const held = new Set<number>();
  Object.assign(map, {
    setPointerCapture: (id: number) => held.add(id),
    hasPointerCapture: (id: number) => held.has(id),
  });
  return {
    ...view,
    map,
    center,
    frame: () => map.querySelector<HTMLElement>(".skg-minimap-frame")!,
    draw: (dots = now, seen = corners) => {
      [now, corners] = [dots, seen];
      draw();
    },
  };
}

test("the dots are painted once for the same nodes, and the frame goes with the view", () => {
  const { draw, frame } = shown();
  expect(painted).toEqual([RED, BLUE]);
  const before = frame().style.left;
  draw(TWO, [
    { x: 40, y: 10 },
    { x: 90, y: -10 },
  ]);
  expect(painted).toHaveLength(2);
  expect(frame().style.left).not.toBe(before);
  draw([TWO[0], { ...TWO[1], x: 200 }]);
  expect(painted).toHaveLength(4);
});

test("for a screen of other pixels, or a page that is zoomed, the dots are painted again", () => {
  const { draw } = shown();
  vi.stubGlobal("devicePixelRatio", 2 * window.devicePixelRatio);
  draw();
  expect(painted).toHaveLength(4);
  draw();
  expect(painted).toHaveLength(4);
});

test("without a node there is no frame, and a press goes nowhere", async () => {
  const { frame, map, center } = shown([]);
  expect(frame().hidden).toBe(true);
  await fireEvent.pointerDown(map, { button: 0, isPrimary: true });
  expect(center).not.toHaveBeenCalled();
});

test("a primary press sends the view there, and while it is held a move does", async () => {
  const { map, center } = shown();
  const at = { pointerId: 1, isPrimary: true, clientY: 52 };
  await fireEvent.pointerMove(map, { ...at, clientX: 80 });
  await fireEvent.pointerDown(map, { ...at, button: 2, clientX: 80 });
  await fireEvent.pointerDown(map, { ...at, isPrimary: false, clientX: 80 });
  expect(center).not.toHaveBeenCalled();
  await fireEvent.pointerDown(map, { ...at, button: 0, clientX: 80 });
  await fireEvent.pointerMove(map, { ...at, clientX: 150 });
  const went = center.mock.calls.map(([place]) => (place as Place).x);
  expect(went[0]).toBeCloseTo(50, 6);
  expect(went[1]).toBeCloseTo(100, 6);
  // The focus stays where it is
  expect(await fireEvent.mouseDown(map)).toBe(false);
});
