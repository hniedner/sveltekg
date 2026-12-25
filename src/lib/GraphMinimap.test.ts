// When the overview map paints, and where a press on it sends the view, over a drawing that only says where its nodes are.
// Its pixels and a real pointer: site/browser/map.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import OverHost from "../../test/OverHost.svelte";
import type { Drawing } from "./drawing-types.ts";
import type { Place } from "./layout/place.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import type { Dot } from "./minimap.ts";
import type { Over } from "./over.ts";

// Nothing until something is observed, as in a browser
let resize = () => {};
let painted: string[] = [];

// jsdom lays nothing out
function size(width: number, height: number) {
  for (const [side, value] of [
    ["clientWidth", width],
    ["clientHeight", height],
  ] as const)
    vi.spyOn(HTMLElement.prototype, side, "get").mockReturnValue(value);
}

beforeEach(() => {
  painted = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly #listener: () => void;
      constructor(listener: () => void) {
        this.#listener = listener;
      }
      observe = (element: unknown) => {
        if (!(element instanceof Element)) throw new TypeError("No element");
        resize = this.#listener;
      };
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
  size(160, 104);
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

// jsdom has no pointer that an element could hold
function holding(map: HTMLElement): HTMLElement {
  const held = new Set<number>();
  return Object.assign(map, {
    setPointerCapture: (id: number) => held.add(id),
    hasPointerCapture: (id: number) => held.has(id),
  });
}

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
  const over: Over = {
    drawing: () => drawing,
    unseen: () => false,
    words: () => DEFAULT_MESSAGES,
  };
  const view = render(OverHost, { over });
  const map = screen.getByRole("img", { name: DEFAULT_MESSAGES.overview });
  resize();
  holding(map);
  return {
    ...view,
    map,
    center,
    over,
    frame: () => map.querySelector<HTMLElement>(".skg-minimap-frame")!,
    draw: (dots = now, seen = corners) => {
      [now, corners] = [dots, seen];
      draw();
    },
  };
}

// In whole pixels
const standing = (frame: HTMLElement) => {
  const { left, top, width, height } = frame.style;
  return { left, top, width, height };
};

test("the frame is what is seen of the graph, and it and the dots are put anew where the map has another size", () => {
  const { frame, map } = shown();
  expect(frame().hidden).toBe(false);
  expect(standing(frame())).toEqual({
    left: "10px",
    top: "38px",
    width: "70px",
    height: "28px",
  });
  expect(map.querySelector("canvas")).toMatchObject({
    width: 160,
    height: 104,
  });
  painted = [];
  size(300, 200);
  resize();
  expect(standing(frame())).toEqual({
    left: "10px",
    top: "72px",
    width: "140px",
    height: "56px",
  });
  expect(map.querySelector("canvas")).toMatchObject({
    width: 300,
    height: 200,
  });
  expect(painted).toEqual([RED, BLUE]);
});

test("a map that changes its size while the pointer holds it is painted sharp for the new one", async () => {
  const { map } = shown();
  await fireEvent.pointerDown(map, { button: 0, isPrimary: true });
  size(300, 200);
  resize();
  expect(map.querySelector("canvas")).toMatchObject({
    width: 300,
    height: 200,
  });
});

test("without a drawing there is no map, and with the next one it is back", async () => {
  const { over, rerender, draw, center } = shown();
  const isThere = () => screen.queryByRole("img") !== null;
  await rerender({ over: { ...over, drawing: () => undefined } });
  expect(isThere()).toBe(false);
  // The old one may still be drawn, and the window have another size
  painted = [];
  draw();
  resize();
  expect(painted).toEqual([]);
  await rerender({ over });
  expect(isThere()).toBe(true);
  // Until it is painted nobody knows where a press on it leads
  await fireEvent.pointerDown(holding(screen.getByRole("img")), {
    button: 0,
    isPrimary: true,
  });
  expect(center).not.toHaveBeenCalled();
  resize();
  expect(painted).toEqual([RED, BLUE]);
});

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

test("where the view shows more than the graph the map holds both: its frame is whole and the dots lie in it as in the view", () => {
  const { draw, frame } = shown();
  draw(TWO, [
    { x: -300, y: 210 },
    { x: 400, y: -210 },
  ]);
  expect(standing(frame())).toEqual({
    left: "10px",
    top: "10px",
    width: "140px",
    height: "84px",
  });
  // Painted anew, as the graph is smaller on the map now
  expect(painted).toHaveLength(4);
  draw();
  expect(painted).toHaveLength(4);
});

test("the map stays as it is while it is held, or the place under the pointer would run away", async () => {
  const { draw, map, center } = shown();
  const wide: [Place, Place] = [
    { x: -300, y: 210 },
    { x: 400, y: -210 },
  ];
  draw(TWO, wide);
  const at = { pointerId: 1, isPrimary: true, clientX: 110, clientY: 52 };
  await fireEvent.pointerDown(map, { ...at, button: 0 });
  draw(TWO, wide.map(({ x, y }) => ({ x: x + 150, y })) as [Place, Place]);
  await fireEvent.pointerMove(map, at);
  const [first, second] = center.mock.calls.map(([place]) => place as Place);
  expect(second.x).toBeCloseTo(first.x, 6);
  painted = [];
  await fireEvent.lostPointerCapture(map, { pointerId: 1 });
  draw();
  expect(painted).toHaveLength(2);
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

test.each([
  ["its own", 1],
  // As by a transform or `zoom` around it
  ["twice its own", 2],
])(
  "a press counts from inside the map's border, wherever the map is on the page, shown at %s size",
  async (_, scale) => {
    const { map, center } = shown();
    // The map's alone is read, and also by way of the prototype
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(300, 200, 162 * scale, 106 * scale),
    );
    vi.spyOn(map, "offsetWidth", "get").mockReturnValue(162);
    vi.spyOn(map, "offsetHeight", "get").mockReturnValue(106);
    vi.spyOn(map, "clientLeft", "get").mockReturnValue(1);
    vi.spyOn(map, "clientTop", "get").mockReturnValue(1);
    await fireEvent.pointerDown(map, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      // The right end of the graph, and 14 pixels above its middle
      clientX: 300 + (1 + 150) * scale,
      clientY: 200 + (1 + 38) * scale,
    });
    const [place] = center.mock.calls[0] as [Place];
    expect(place.x).toBeCloseTo(100, 6);
    expect(place.y).toBeCloseTo(10, 6);
  },
);
