// What the view goes with while the nodes move. The camera is a fake; that it moves the picture is for the browser specs.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { resolveStyles } from "./style.ts";
import { view } from "./view.ts";

const data = { nodes: [{ id: "a", label: "" }], edges: [] };
const start = new Map([["a", { x: 1, y: 2 }]]);
const later = new Map([["a", { x: 5, y: 6 }]]);

function viewed(ratio = 1) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  const heard: string[] = [];
  const seen: Parameters<typeof view>[0] = {
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }) => ({ x, y }),
    setCustomBBox: (box) => heard.push(`box from ${box.x[0]}`),
    refresh: () => undefined,
    getCamera: () => ({
      ratio,
      isAnimating: () => false,
      cancelAnimation: () => heard.push("stop"),
      setState: (to) => heard.push(`jump to ${to.x} at ${to.ratio}`),
      animate: (to) => heard.push(`glide to ${to.x} at ${to.ratio}`),
    }),
  };
  const it = view(seen, keys);
  /** What was heard since the last look */
  const since = () => heard.splice(0);
  return { it, since };
}

test("at first it goes with nothing", () => {
  const { it, since } = viewed();
  it.follow(later);
  expect(since()).toEqual([]);
});

test("once the graph is shown whole, it stays whole while the nodes move", () => {
  const { it, since } = viewed();
  it.fit(start);
  expect(since()).toEqual(["box from 1", "stop", "jump to 0.5 at 1"]);
  it.follow(later);
  expect(since()).toEqual(["box from 5", "stop", "jump to 0.5 at 1"]);
});

test.each([
  ["jumpTo", ["stop", "jump to 1 at 0.5"]],
  ["glideTo", ["glide to 1 at 0.5"]],
] as const)("after %s it goes with the node", (method, first) => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it[method]("a");
  expect(since()).toEqual(first);
  it.follow(later);
  // As close to the graph as it is by then
  expect(since()).toEqual(["box from 5", "stop", "jump to 5 at 0.5"]);
});

test("a view that is closer already stays as close", () => {
  const { it, since } = viewed(0.1);
  it.jumpTo("a");
  expect(since()).toEqual(["stop", "jump to 1 at 0.1"]);
});

test("a zoom by the user leaves it to them, and goes on", () => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it.leave();
  it.follow(later);
  expect(since()).toEqual([]);
});

test("released, it stops and goes with nothing until it is sent somewhere again", () => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it.release();
  expect(since()).toEqual(["stop"]);
  it.follow(later);
  expect(since()).toEqual([]);
  it.fit(later);
  since();
  it.follow(start);
  expect(since()).toEqual(["box from 1", "stop", "jump to 0.5 at 1"]);
});

// A camera that keeps a state, as sigma's does: a glide runs until the test moves it on, and only cancelAnimation
// stops it. It tells where a view ends up, not how it was asked to get there.
function zoomable(ratio = 1) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  let state = { x: 0.3, y: 0.7, angle: 0, ratio };
  let target: typeof state | undefined;
  const camera = {
    get ratio() {
      return state.ratio;
    },
    isAnimating: () => target !== undefined,
    setState: (to: Partial<typeof state>) => {
      state = { ...state, ...to };
    },
    animate: (to: Partial<typeof state>) => {
      target = { ...state, ...to };
    },
    cancelAnimation: () => {
      target = undefined;
    },
  };
  const seen = {
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }: { x: number; y: number }) => ({ x, y }),
    setCustomBBox: () => undefined,
    refresh: () => undefined,
    getCamera: () => camera,
  };
  return {
    it: view(seen, keys),
    now: () => state,
    gliding: camera.isAnimating,
    /** The glide gets half way */
    half: () => {
      const to = target!;
      state = { ...state, ratio: (state.ratio + to.ratio) / 2 };
    },
    /** The glide, if there still is one, ends */
    arrive: () => {
      state = target ?? state;
      target = undefined;
    },
  };
}

test.each([
  ["a step in", 1, 1, 1 / 1.5],
  ["a step out", 1, -1, 1.5],
  ["three steps at once add up", 1, 3, 1 / 1.5 ** 3],
  ["from where the view is", 0.5, 1, 0.5 / 1.5],
  ["in no further than 20 times the whole", 0.06, 1, 1 / 20],
  ["nor by many steps", 1, 100, 1 / 20],
  ["out no further than 4 times the whole", 3, -1, 4],
  ["nor by many steps out", 1, -100, 4],
  ["back out from the closest", 1 / 20, -1, 1.5 / 20],
  ["back in from the furthest", 4, 1, 4 / 1.5],
])("zoom: %s", (_, ratio, steps, expected) => {
  const { it, now } = zoomable(ratio);
  it.zoom(steps, true);
  expect(now().ratio).toBeCloseTo(expected, 10);
  // The view keeps its middle
  expect(now()).toMatchObject({ x: 0.3, y: 0.7, angle: 0 });
});

test("a zoom glides, unless it is to be still", () => {
  const gliding = zoomable();
  gliding.it.zoom(1, false);
  expect(gliding.gliding()).toBe(true);
  expect(gliding.now().ratio).toBe(1);
  gliding.arrive();
  expect(gliding.now()).toMatchObject({ x: 0.3, y: 0.7 });
  expect(gliding.now().ratio).toBeCloseTo(1 / 1.5, 10);

  const still = zoomable();
  still.it.zoom(1, true);
  expect(still.gliding()).toBe(false);
  expect(still.now().ratio).toBeCloseTo(1 / 1.5, 10);
});

test.each([
  ["further the same way", 1, 1 / 1.5 ** 2],
  ["back", -1, 1],
])(
  "a step during a glide counts from where the glide goes: %s",
  (_, second, expected) => {
    const { it, now, half, arrive } = zoomable();
    it.zoom(1, false);
    half();
    it.zoom(second, false);
    arrive();
    expect(now().ratio).toBeCloseTo(expected, 10);
  },
);

test("a still step during a glide ends the glide where both steps lead", () => {
  const { it, now, half, arrive } = zoomable();
  it.zoom(1, false);
  half();
  it.zoom(1, true);
  arrive();
  expect(now().ratio).toBeCloseTo(1 / 1.5 ** 2, 10);
});

test.each([
  ["that was stopped", (it: ReturnType<typeof view>) => it.release()],
  [
    "that a still step ended",
    (it: ReturnType<typeof view>) => it.zoom(1, true),
  ],
])("a glide %s is not counted from any more", (_, end) => {
  const { it, now, half, arrive } = zoomable();
  it.zoom(1, false);
  half();
  end(it);
  // The user's own wheel or pinch, which sigma puts in the camera
  arrive();
  const wheeled = now().ratio * 2;
  now().ratio = wheeled;
  it.zoom(1, false);
  arrive();
  expect(now().ratio).toBeCloseTo(wheeled / 1.5, 10);
});

test("a zoom leaves what the view goes with", () => {
  const { it, since } = viewed();
  it.fit(start);
  it.zoom(1, true);
  since();
  it.follow(later);
  expect(since()).toEqual([]);
});

test("a flight to a node during a zoom stays as close as the zoom goes", () => {
  const { it, now, half, arrive } = zoomable();
  it.zoom(3, false);
  half();
  it.glideTo("a");
  arrive();
  expect(now()).toMatchObject({ x: 1, y: 2 });
  expect(now().ratio).toBeCloseTo(1 / 1.5 ** 3, 10);
});
