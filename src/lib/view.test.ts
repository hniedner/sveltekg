// What the view goes with while the nodes move. The camera is a fake; that it moves the picture is for the browser specs.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { resolveStyles } from "./style.ts";
import { view } from "./view.ts";

const data = { nodes: [{ id: "a", label: "" }], edges: [] };
const start = new Map([["a", { x: 1, y: 2 }]]);
const later = new Map([["a", { x: 5, y: 6 }]]);

// For the fakes of the tests that move no view across the screen
const SCREEN = {
  getDimensions: () => ({ width: 800, height: 400 }),
  viewportToFramedGraph: ({ x, y }: { x: number; y: number }) => ({ x, y }),
  framedGraphToViewport: ({ x, y }: { x: number; y: number }) => ({ x, y }),
  getCustomBBox: () => null,
  setSetting: () => undefined,
};

function viewed(ratio = 1) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  const heard: string[] = [];
  const seen: Parameters<typeof view>[0] = {
    ...SCREEN,
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }) => ({ x, y }),
    setCustomBBox: (box) => heard.push(`box from ${box?.x[0]}`),
    refresh: () => undefined,
    getCamera: () => ({
      ratio,
      getState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
      getPreviousState: () => ({ x: 0.4, y: 0.4, angle: 0, ratio }),
      isAnimating: () => false,
      cancelAnimation: () => heard.push("stop"),
      setState: (to) => heard.push(`jump to ${to.x} at ${to.ratio}`),
      animate: (to) => heard.push(`glide to ${to.x} at ${to.ratio}`),
    }),
  };
  const it = view(seen, keys);
  /** What was heard since the last look */
  const since = () => heard.splice(0);
  const hide = () => graph.dropNode(keys.of("a"));
  return { it, since, hide };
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

test("a glimpse of the whole graph stops no glide, and leaves the view, how it moved last and the sizes as they were", () => {
  const { it, since } = viewed(0.1);
  const back = it.glimpse(later);
  expect(since()).toEqual(["jump to 0.5 at 1", "box from 5"]);
  back();
  expect(since()).toEqual([
    "box from undefined",
    "jump to 0.4 at 0.1",
    "jump to 0.5 at 0.1",
  ]);
});

test("a view whose middle is put somewhere is there at once, as close as before, and stays there", () => {
  const { it, since } = viewed(0.7);
  it.fit(start);
  since();
  it.center({ x: 3, y: 4 });
  expect(since()).toEqual(["stop", "jump to 3 at 0.7"]);
  it.follow(later);
  expect(since()).toEqual([]);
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
    getState: () => ({ ...state }),
    getPreviousState: () => ({ ...state }),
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
    ...SCREEN,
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

// A view of 800 by 400 pixels over a camera that keeps a state, as sigma's does: at ratio 1 the shorter side shows one
// unit of the graph, and `y` grows upwards there, downwards on the screen. The nodes are named by where they stand in
// the view at the start.
const SIZE = { width: 800, height: 400 };
const PIXELS = {
  inside: { x: 200, y: 100 },
  edge: { x: 798, y: 200 },
  right: { x: 2000, y: 200 },
  above: { x: 400, y: -300 },
};
type Node = keyof typeof PIXELS;
type At = { x: number; y: number };

function placed(ratio = 1) {
  let state = { x: 0.5, y: 0.5, angle: 0, ratio };
  let target: typeof state | undefined;
  // As if the camera were at `seen`, where that is given
  type Seen = { cameraState: typeof state };
  const framed = ({ x, y }: At, seen?: Seen) => {
    const from = seen?.cameraState ?? state;
    return {
      x: from.x + ((x - SIZE.width / 2) * from.ratio) / SIZE.height,
      y: from.y - ((y - SIZE.height / 2) * from.ratio) / SIZE.height,
    };
  };
  const onScreen = ({ x, y }: At, seen?: Seen) => {
    const from = seen?.cameraState ?? state;
    return {
      x: SIZE.width / 2 + ((x - from.x) * SIZE.height) / from.ratio,
      y: SIZE.height / 2 - ((y - from.y) * SIZE.height) / from.ratio,
    };
  };
  const ids = Object.keys(PIXELS) as Node[];
  // Where the nodes are in the graph, the same at every ratio
  const places = new Map(
    ids.map((id) => [
      id,
      {
        x: 0.5 + (PIXELS[id].x - SIZE.width / 2) / SIZE.height,
        y: 0.5 - (PIXELS[id].y - SIZE.height / 2) / SIZE.height,
      },
    ]),
  );
  const all = { nodes: ids.map((id) => ({ id, label: "" })), edges: [] };
  const keys = new Keys();
  const graph = toGraph(all, resolveStyles(all, {}), places, keys);
  const camera = {
    get x() {
      return state.x;
    },
    get y() {
      return state.y;
    },
    get ratio() {
      return state.ratio;
    },
    getState: () => ({ ...state }),
    getPreviousState: () => ({ ...state }),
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
    graphToFramedGraph: (place: At) => place,
    setCustomBBox: () => undefined,
    refresh: () => undefined,
    getCamera: () => camera,
    getDimensions: () => SIZE,
    getStagePadding: () => 0,
    getNodeDisplayData: (key: string) => graph.getNodeAttributes(key),
    viewportToFramedGraph: framed,
    viewportToGraph: framed,
    framedGraphToViewport: onScreen,
    graphToViewport: onScreen,
    getCustomBBox: () => null,
    setSetting: () => undefined,
  };
  return {
    it: view(seen, keys),
    places,
    now: () => state,
    gliding: camera.isAnimating,
    /** The glide, if there still is one, ends */
    arrive: () => {
      state = target ?? state;
      target = undefined;
    },
    /** Whether the node is in view, away from its edges */
    within: (id: Node) => {
      const { x, y } = onScreen(places.get(id)!);
      return x >= 16 && x <= 784 && y >= 16 && y <= 384;
    },
  };
}

test.each(["edge", "right", "above"] as const)(
  "reveal brings the node %s into view and leaves the zoom",
  (id) => {
    const { it, now, within } = placed();
    it.reveal(id, true);
    expect(within(id)).toBe(true);
    expect(now().ratio).toBe(1);
  },
);

test("reveal brings a node into view from a close view too, and leaves the zoom", () => {
  const { it, now, within } = placed(0.1);
  it.reveal("inside", true);
  expect(within("inside")).toBe(true);
  expect(now().ratio).toBe(0.1);
});

test("reveal does not move the view for a node that is well inside", () => {
  const { it, now, gliding } = placed();
  const before = now();
  it.reveal("inside", false);
  expect(gliding()).toBe(false);
  expect(now()).toEqual(before);
});

test("reveal glides, unless it is to be still", () => {
  const { it, gliding, arrive, within } = placed();
  it.reveal("right", false);
  expect(gliding()).toBe(true);
  expect(within("right")).toBe(false);
  arrive();
  expect(within("right")).toBe(true);
});

test("reveal during a zoom stays as close as the zoom goes", () => {
  const { it, now, arrive, within } = placed();
  it.zoom(1, false);
  it.reveal("right", false);
  arrive();
  expect(now().ratio).toBeCloseTo(1 / 1.5, 10);
  expect(within("right")).toBe(true);
});

// How far the middle of the view has gone, in graph units: a view of ratio 1 is 2 wide and 1 high
const gone = ({ x, y }: At) => [x - 0.5, y - 0.5];
const near = (values: number[]) =>
  values.map((value) => expect.closeTo(value, 10) as number);

test.each([
  ["sideways", 0.25, 0, 1, [0.5, 0]],
  ["upwards or downwards", 0, 0.25, 1, [0, 0.25]],
  ["by less of the graph when closer", 0.25, 0.25, 0.5, [0.25, 0.125]],
])(
  "pan moves the view by a share of itself, %s",
  (_, x, y, ratio, expected) => {
    const there = placed(ratio);
    there.it.pan(x, y, true);
    expect(gone(there.now()).map(Math.abs)).toEqual(near(expected));
    expect(there.now().ratio).toBe(ratio);
    // The other sign is the other way
    const back = placed(ratio);
    back.it.pan(-x, -y, true);
    expect(gone(back.now())).toEqual(
      near(gone(there.now()).map((value) => -value)),
    );
  },
);

test("pan glides, unless it is to be still, and a step during a glide counts from where it goes", () => {
  const { it, now, gliding, arrive } = placed();
  it.pan(0.25, 0, false);
  expect(gliding()).toBe(true);
  expect(now().x).toBe(0.5);
  it.pan(0.25, 0, false);
  arrive();
  expect(Math.abs(gone(now())[0])).toBeCloseTo(1, 10);
});

test("pan during a zoom stays as close as the zoom goes", () => {
  const { it, now, arrive } = placed();
  it.zoom(1, false);
  it.pan(0.25, 0, false);
  arrive();
  expect(now().ratio).toBeCloseTo(1 / 1.5, 10);
});

test.each([
  ["pan", (it: ReturnType<typeof view>) => it.pan(0.25, 0, true)],
  ["reveal", (it: ReturnType<typeof view>) => it.reveal("right", true)],
])(
  "after %s the view stays where the user has it while the nodes move",
  (_, move) => {
    const { it, places, now } = placed();
    it.fit(places);
    move(it);
    const left = now();
    it.follow(places);
    expect(now()).toEqual(left);
  },
);

test("after stay the view goes with nothing, not even its scale, and to a node it is sent to once that has arrived", () => {
  const { it, since } = viewed();
  it.fit(start);
  it.stay();
  since();
  it.follow(later);
  it.follow(later, true);
  expect(since()).toEqual([]);
  it.glideTo("a");
  since();
  it.follow(later);
  expect(since()).toEqual([]);
  it.follow(later, true);
  expect(since()).toEqual(["glide to 1 at 0.5"]);
});

test.each([
  ["moves the view", (it: ReturnType<typeof view>) => it.leave()],
  ["zooms", (it: ReturnType<typeof view>) => it.zoom(1, true)],
])("a user who %s before the node has arrived keeps the view", (_, act) => {
  const { it, since } = viewed();
  it.stay();
  it.glideTo("a");
  act(it);
  since();
  it.follow(later, true);
  expect(since()).toEqual([]);
});

test("shown whole after stay, the view goes with the nodes again", () => {
  const { it, since } = viewed();
  it.stay();
  it.fit(start);
  since();
  it.follow(later);
  expect(since()).toEqual(["box from 5", "stop", "jump to 0.5 at 1"]);
});

test("a node that is not drawn, as while the browser has taken the drawing away, is not revealed", () => {
  const { it, now } = placed();
  const before = now();
  it.reveal("unknown", true);
  expect(now()).toEqual(before);
});

test("a node that is hidden before it has arrived is not gone to", () => {
  const { it, since, hide } = viewed();
  it.stay();
  it.glideTo("a");
  since();
  hide();
  it.follow(later, true);
  expect(since()).toEqual([]);
});

test("a view that was to jump to a node also jumps when that has arrived", () => {
  const { it, since } = viewed();
  it.stay();
  it.jumpTo("a");
  since();
  it.follow(later, true);
  expect(since()).toEqual(["stop", "jump to 1 at 0.5"]);
});

test("in a large graph the view comes as close to a node as the nodes need to be drawn at their size", () => {
  const ids = Array.from({ length: 900 }, (_, i) => `n${i}`);
  const all = { nodes: ids.map((id) => ({ id, label: "" })), edges: [] };
  const places = new Map(
    ids.map((id, i) => [id, { x: i % 30, y: Math.floor(i / 30) }]),
  );
  const keys = new Keys();
  const graph = toGraph(all, resolveStyles(all, {}), places, keys);
  let ratio = 1;
  const it = view(
    {
      getGraph: () => graph,
      // The whole graph is 29 across, in 580 pixels
      graphToFramedGraph: ({ x, y }) => ({ x: x / 29, y: y / 29 }),
      framedGraphToViewport: ({ x, y }) => ({ x: 580 * x, y: 580 * y }),
      viewportToFramedGraph: ({ x, y }) => ({ x: x / 580, y: y / 580 }),
      getDimensions: () => ({ width: 600, height: 600 }),
      setCustomBBox: () => undefined,
      getCustomBBox: () => null,
      refresh: () => undefined,
      setSetting: () => undefined,
      getCamera: () => ({
        get ratio() {
          return ratio;
        },
        getState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
        getPreviousState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
        isAnimating: () => false,
        cancelAnimation: () => undefined,
        setState: (to) => (ratio = to.ratio ?? ratio),
        animate: () => undefined,
      }),
    },
    keys,
  );
  it.measure(10);
  expect(it.share()).toBeCloseTo(20 / 50, 10);
  it.jumpTo("n5");
  expect(it.share()).toBeCloseTo(1, 10);
  expect(ratio).toBeCloseTo(20 / 50, 10);
});
