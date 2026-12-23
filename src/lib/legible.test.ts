// How large things are drawn, and how close the view comes, by how far apart the nodes are on the screen. The drawing
// library is a fake that scales and limits as it does; what is drawn is for the browser specs.
import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { Keys, putNodes, toGraph } from "./graph.ts";
import { ForceRun } from "./layout/force.ts";
import { layOut } from "./layout/layout.ts";
import { boxOf, type Place, type Places } from "./layout/place.ts";
import { closestAt, keepSingles, radiusAt, shareAt } from "./legible.ts";
import { resolveStyles } from "./style.ts";
import { view } from "./view.ts";
import { distance, graph, median, terminology } from "../../test/graphs.ts";

test.each([
  ["far apart", 400, 10, 1],
  ["just with room: 2.5 times the diameter", 50, 10, 1],
  ["just without", 49, 10, 0.98],
  ["half as far", 25, 10, 0.5],
  ["close together", 1, 10, 0.02],
  ["larger nodes need more room", 100, 40, 0.5],
  ["smaller ones less", 20, 4, 1],
  ["one node, of whatever size", Infinity, 1e308, 1],
])(
  "the share of their size that all is drawn at, %s",
  (_, apart, size, share) => {
    expect(shareAt(apart, size)).toBeCloseTo(share, 10);
  },
);

test.each([
  ["a small graph: a twentieth of the whole", 300, 1 / 20],
  ["neighbours that are 160 px apart there", 8, 1 / 20],
  ["a larger graph: until they are", 4, 1 / 40],
  ["a very large one", 0.4, 1 / 400],
])("the closest view, %s", (_, apart, ratio) => {
  expect(closestAt(apart)).toBeCloseTo(ratio, 10);
});

test.each([
  ["with room", 10, 1, false, [10, 10]],
  ["with less room", 10, 0.5, false, [5, 5]],
  ["with hardly any: a dot", 10, 0.02, false, [2, 3]],
  ["a large one with hardly any", 40, 0.1, false, [4, 4]],
  ["singled out, with room", 10, 1, true, [10, 10]],
  ["singled out, with little less", 10, 0.9, true, [9, 9]],
  ["singled out, with hardly any", 10, 0.02, true, [8, 8]],
  ["a large one singled out", 40, 0.1, true, [32, 32]],
] as const)("a node's radius %s", (_, size, share, single, [least, most]) => {
  const radius = radiusAt(size, share, single);
  expect(radius).toBeGreaterThanOrEqual(least - 1e-9);
  expect(radius).toBeLessThanOrEqual(most + 1e-9);
});

const SCREEN = { width: 1000, height: 600 };
// What the drawing library leaves free around the whole graph
const PADDING = 30;
type State = { x: number; y: number; angle: number; ratio: number };

// The view over a fake of the drawing library that scales the graph to its box and holds the camera to its limits,
// anew with each setting, as sigma 4.1.2 does
function staged(data: GraphData, places: Places, size = 10) {
  const keys = new Keys();
  const drawn = (of: GraphData, at: Places) =>
    toGraph(of, resolveStyles(of, {}), at, keys);
  let shown = drawn(data, places);
  let box = boxOf(places);
  const limits = { minCameraRatio: 1 / 20, maxCameraRatio: 4 };
  let state: State = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
  const setState = (to: Partial<State>) => {
    state = { ...state, ...to };
    state.ratio = Math.min(
      limits.maxCameraRatio,
      Math.max(limits.minCameraRatio, state.ratio),
    );
  };
  // A box without a width or height has one unit of it
  const sides = () => [box.x[1] - box.x[0] || 1, box.y[1] - box.y[0] || 1];
  const longest = () => Math.max(...sides());
  const pixels = () => {
    const [width, height] = sides().map((side) => side / longest());
    return Math.min(
      (SCREEN.width - 2 * PADDING) / width,
      (SCREEN.height - 2 * PADDING) / height,
    );
  };
  const shares: number[] = [];
  const settings: number[] = [];
  type Seen = { cameraState: State };
  const sigma: Parameters<typeof view>[0] = {
    getGraph: () => shown,
    graphToFramedGraph: ({ x, y }: Place) => ({
      x: 0.5 + (x - (box.x[0] + box.x[1]) / 2) / longest(),
      y: 0.5 + (y - (box.y[0] + box.y[1]) / 2) / longest(),
    }),
    framedGraphToViewport: ({ x, y }: Place, seen?: Seen) => {
      const from = seen?.cameraState ?? state;
      return {
        x: SCREEN.width / 2 + ((x - from.x) * pixels()) / from.ratio,
        y: SCREEN.height / 2 - ((y - from.y) * pixels()) / from.ratio,
      };
    },
    viewportToFramedGraph: ({ x, y }: Place, seen?: Seen) => {
      const from = seen?.cameraState ?? state;
      return {
        x: from.x + ((x - SCREEN.width / 2) * from.ratio) / pixels(),
        y: from.y - ((y - SCREEN.height / 2) * from.ratio) / pixels(),
      };
    },
    getDimensions: () => SCREEN,
    getCustomBBox: () => box ?? null,
    setCustomBBox: (to: typeof box) => {
      box = to;
    },
    refresh: () => shares.push(it.share(1)),
    setSetting: (key: keyof typeof limits, value: number) => {
      settings.push(value);
      limits[key] = value;
      setState(state);
    },
    getCamera: () => ({
      get ratio() {
        return state.ratio;
      },
      getState: () => ({ ...state }),
      getPreviousState: () => ({ ...state }),
      isAnimating: () => false,
      setState,
      animate: setState,
      cancelAnimation: () => undefined,
    }),
  };
  const it = view(sigma, keys);
  it.measure(size);
  it.fit(places);
  return {
    it,
    /** The share of the whole graph each time it was drawn, and what the camera was limited to */
    drawn: shares,
    limits: settings,
    /** The nodes have moved, and are still on their way */
    move: (to: Places) => {
      putNodes(shown, to);
      it.follow(to);
    },
    now: () => state,
    /** The user's wheel, which the drawing library turns within its limits */
    wheel: (times: number) => setState({ ratio: state.ratio / times }),
    /** Other data in the same view, as the drawing shows them */
    show: (of: GraphData, at: Places) => {
      it.stay();
      shown = drawn(of, at);
      it.measure(size);
    },
    /** The nodes have moved to where they stay, as the drawing shows it */
    arrive: (at: Places) => {
      putNodes(shown, at);
      it.follow(at, true);
    },
    /** How far apart two places are on the screen */
    apart: (a: Place, b: Place) =>
      distance(
        sigma.framedGraphToViewport(sigma.graphToFramedGraph(a)),
        sigma.framedGraphToViewport(sigma.graphToFramedGraph(b)),
      ),
  };
}

const isolated = (count: number) =>
  graph(Array.from({ length: count }, (_, i) => `n${i}`).join(" "));

// So many nodes in rows, 80 apart
function rows(count: number) {
  const data = isolated(count);
  const places = layOut(data, "grid", {});
  const [a, b] = [places.get("n0")!, places.get("n1")!];
  return { data, places, a, b };
}

test("a small graph is drawn at its size at every zoom", () => {
  const { data, places } = rows(9);
  const { it } = staged(data, places);
  for (const ratio of [1 / 20, 0.3, 1, 4]) expect(it.share(ratio)).toBe(1);
});

test("a large graph is drawn smaller in step with how far apart its nodes are, up to its size", () => {
  const { data, places, a, b } = rows(2500);
  const { it, now, apart } = staged(data, places);
  const seen = new Set<string>();
  for (const steps of [-2, 0, 1, 1, 1, 1, 1, 1]) {
    it.zoom(steps, true);
    const wanted = Math.min(1, apart(a, b) / 50);
    expect(it.share(now().ratio)).toBeCloseTo(wanted, 6);
    seen.add(wanted.toFixed(2));
  }
  expect(seen.has("1.00")).toBe(true);
  expect(seen.size).toBeGreaterThan(5);
});

test("the nodes of the graph's own style say how much room there must be", () => {
  const { data, places, a, b } = rows(2500);
  const { it, now, apart } = staged(data, places, 4);
  expect(it.share(now().ratio)).toBeCloseTo(apart(a, b) / 20, 6);
});

test.each([
  ["a step after the other", (it: ReturnType<typeof view>) => it.zoom(1, true)],
  ["in a glide", (it: ReturnType<typeof view>) => it.zoom(1, false)],
])("a large graph is seen until neighbours are 160 px apart, %s", (_, step) => {
  const { data, places, a, b } = rows(10_000);
  const { it, now, apart } = staged(data, places);
  for (let times = 0; times < 20; times += 1) step(it);
  expect(apart(a, b)).toBeCloseTo(160, 6);
  expect(now().ratio).toBeLessThan(1 / 20);
  it.zoom(-100, true);
  expect(now().ratio).toBe(4);
});

test("the wheel comes as close as the steps do", () => {
  const { data, places, a, b } = rows(10_000);
  const { wheel, apart } = staged(data, places);
  wheel(1000);
  expect(apart(a, b)).toBeCloseTo(160, 6);
});

const none = { nodes: [], edges: [] };
test.each<[string, GraphData, Places]>([
  ["no node", none, new Map()],
  ["one node", graph("n0"), new Map([["n0", { x: 7, y: 7 }]])],
  [
    "two nodes",
    graph("n0 n1"),
    new Map([
      ["n0", { x: 0, y: 0 }],
      ["n1", { x: 80, y: 0 }],
    ]),
  ],
])("%s: full size, and the closest view is a twentieth", (_, data, places) => {
  const { it, now } = staged(data, places);
  for (const ratio of [1 / 20, 1, 4]) expect(it.share(ratio)).toBe(1);
  it.zoom(100, true);
  expect(now()).toMatchObject({ x: 0.5, y: 0.5 });
  expect(now().ratio).toBeCloseTo(1 / 20, 10);
});

test("nodes that stand on one another but for the last digits have all the room", () => {
  const { data, places } = rows(400);
  const twins = new Map(
    [...places].map(([id, { x, y }], i) => [
      id,
      i % 2 === 0 ? { x, y } : { x: x - 80 + 1e-10, y },
    ]),
  );
  const { it, now } = staged(data, twins);
  expect(it.share(1)).toBe(1);
  it.zoom(100, true);
  expect(now().ratio).toBeCloseTo(1 / 20, 10);
});

test("the one node that is left of a large graph has all the room", () => {
  const { data, places } = rows(10_000);
  const { it, now, show } = staged(data, places);
  expect(it.share(1)).toBeLessThan(0.2);
  show(graph("n5"), places);
  expect(it.share(1)).toBe(1);
  it.zoom(100, true);
  expect(now().ratio).toBeCloseTo(1 / 20, 10);
});

// Every tenth node of every tenth row
const tenth = ({ data }: ReturnType<typeof rows>): GraphData => ({
  nodes: data.nodes.filter(
    (_, i) => i % 10 === 0 && Math.floor(i / 100) % 10 === 0,
  ),
  edges: [],
});

test("a view that is closer than a changed graph allows stays, and has the new limit once the user has left it", () => {
  const all = rows(10_000);
  const { it, now, wheel, show } = staged(all.data, all.places);
  it.zoom(100, true);
  const before = { ...now() };
  expect(before.ratio).toBeLessThan(1 / 20);
  show(tenth(all), all.places);
  expect(now()).toEqual(before);
  // Neither of these is a way out
  it.pan(0.01, 0, true);
  expect(now().ratio).toBe(before.ratio);
  it.zoom(1, true);
  expect(now().ratio).toBe(before.ratio);
  // The first step out is one step
  it.zoom(-1, true);
  expect(now().ratio).toBeCloseTo(before.ratio * 1.5, 10);
  wheel(1 / 10);
  it.zoom(100, true);
  expect(now().ratio).toBeCloseTo(1 / 20, 10);
});

test("nodes that make room for each other are drawn larger, and the closest view follows", () => {
  const all = rows(10_000);
  const { it, now, show } = staged(all.data, all.places);
  const crowded = it.share(1);
  show(tenth(all), all.places);
  expect(it.share(4)).toBeCloseTo((10 * crowded) / 4, 6);
  show(all.data, all.places);
  expect(it.share(1)).toBeCloseTo(crowded, 6);
  it.zoom(100, true);
  expect(now().ratio).toBeLessThan(1 / 20);
});

test("once a layout has settled, the share is that of where the nodes have come to stand", () => {
  const { data, places, a, b } = rows(2500);
  // Each two nodes of a row close together at first
  const paired = new Map(
    [...places].map(([id, { x, y }], i) => [
      id,
      { x: i % 2 === 0 ? x : x - 72, y },
    ]),
  );
  const { it, now, apart, arrive } = staged(data, paired);
  const early = it.share(now().ratio);
  arrive(places);
  expect(it.share(now().ratio)).toBeCloseTo(apart(a, b) / 50, 6);
  expect(it.share(now().ratio)).toBeGreaterThan(5 * early);
});

// The middle of how far some of the nodes are from the one nearest to them
function usual(places: Places): number {
  const all = [...places.values()];
  const some = all.filter((_, i) => i % Math.ceil(all.length / 500) === 0);
  return median(
    some.map((place) =>
      all.reduce(
        (least, other) =>
          other === place ? least : Math.min(least, distance(place, other)),
        Infinity,
      ),
    ),
  );
}

// A force layout after so many steps: the whole run of a large graph takes seconds
function forced(data: GraphData, steps: number): Places {
  const run = new ForceRun(data);
  for (let step = 0; step < steps && !run.done; step += 1) run.step();
  return run.places();
}

test.each<[string, number, (data: GraphData) => Places]>([
  ["hierarchy", 500, (data) => layOut(data, "hierarchy", {})],
  ["hierarchy", 2000, (data) => layOut(data, "hierarchy", {})],
  ["hierarchy", 5000, (data) => layOut(data, "hierarchy", {})],
  ["force, settled", 300, (data) => forced(data, Infinity)],
  ["force, on its way", 500, (data) => forced(data, 40)],
  ["force, on its way", 2000, (data) => forced(data, 10)],
  ["force, on its way", 5000, (data) => forced(data, 4)],
])(
  "%s: at the closest view of %i nodes the usual neighbours have room for nodes of full size",
  (_, size, layout) => {
    const data = terminology(size);
    const places = layout(data);
    const { it, now, apart } = staged(data, places);
    it.zoom(100, true);
    const share = it.share(now().ratio);
    expect(share).toBe(1);
    const between = apart({ x: 0, y: 0 }, { x: usual(places), y: 0 });
    expect(between).toBeGreaterThanOrEqual(2.5 * 20 * share);
  },
);

test("the closest view leaves room for nodes that are large by the graph's own style", () => {
  expect(closestAt(4, 10)).toBeCloseTo(1 / 40, 10);
  expect(closestAt(4, 40)).toBeCloseTo(4 / 200, 10);
  const { data, places } = rows(10_000);
  const { it, now } = staged(data, places, 40);
  it.zoom(100, true);
  expect(it.share(now().ratio)).toBeCloseTo(1, 10);
});

test("each time the graph is scaled it is drawn with the share it has then, and settling moves no limit on its way", () => {
  const { data, places } = rows(2500);
  const { it, drawn, limits, move } = staged(data, places);
  const larger = (by: number) =>
    new Map(
      [...places].map(([id, { x, y }], i) => [
        id,
        i % 2 ? { x, y } : { x: x + by, y },
      ]),
    );
  drawn.length = 0;
  limits.length = 0;
  for (const by of [10, 20, 30]) move(larger(by));
  expect(drawn).toHaveLength(3);
  expect(limits).toEqual([]);
  move(larger(40));
  expect(drawn[3]).toBeCloseTo(it.share(1), 10);
  expect(drawn[3]).not.toBeCloseTo(drawn[0], 3);
});

test("nodes that are gone are not drawn anew, and one that was told its size at another share is", () => {
  let share = 1;
  const there = new Set(["1", "2"]);
  const drawn: string[][] = [];
  const it = keepSingles(
    () => share,
    (key) => there.has(key),
    (keys) => drawn.push(keys),
  );
  it.mark(["1", "gone"]);
  it.hover("gone too");
  share = 0.5;
  it.drawn();
  expect(drawn).toEqual([["1"]]);
  it.mark(["gone"]);
  share = 0.6;
  it.drawn();
  expect(drawn).toHaveLength(1);
  // Told its size on the way of the camera, which is back by the time it is drawn
  it.mark(["2"]);
  share = 0.2;
  const [node] = toGraph(
    graph("n0"),
    resolveStyles(graph("n0"), {}),
    new Map([["n0", { x: 0, y: 0 }]]),
  ).mapNodes((_, drawnNode) => drawnNode);
  const state = {
    isHovered: false,
    selected: true,
    spotlit: false,
    muted: false,
  };
  expect(it.size(node, state)).toBeCloseTo(8 / 0.2, 10);
  share = 0.6;
  it.drawn();
  expect(drawn).toEqual([["1"], ["2"]]);
  it.drawn();
  expect(drawn).toHaveLength(2);
});

test("the nodes that are singled out are drawn anew when the share has changed, and only then", () => {
  let share = 1;
  const drawn: string[][] = [];
  const it = keepSingles(
    () => share,
    () => true,
    (keys) => drawn.push(keys),
  );
  share = 0.5;
  it.drawn();
  expect(drawn).toEqual([]);
  it.mark(["1", "2"]);
  it.hover("2");
  it.drawn();
  expect(drawn).toEqual([]);
  share = 0.6;
  it.drawn();
  it.drawn();
  expect(drawn).toEqual([["1", "2"]]);
  it.mark([]);
  share = 0.7;
  it.drawn();
  expect(drawn).toEqual([["1", "2"], ["2"]]);
  it.hover();
  share = 0.8;
  it.drawn();
  expect(drawn).toHaveLength(2);
});

test("a glimpse of the whole graph has the limits that it has when it is shown whole, and gives the view's back", () => {
  const { data, places } = rows(10_000);
  const { it, limits, show, now, wheel } = staged(data, places);
  const grown = graph([...data.nodes.map(({ id }) => id), "far"].join(" "));
  const there = new Map([...places, ["far", { x: 50_000, y: 0 }]]);
  show(grown, there);
  it.leave();
  wheel(1000);
  const [before, limit] = [now(), limits.at(-1)];
  const back = it.glimpse(there);
  const glimpsed = limits.at(-1);
  expect(glimpsed).toBeLessThan(limit!);
  back();
  expect(now()).toEqual(before);
  expect(limits.at(-1)).toBe(limit);
  it.fit(there);
  expect(limits.at(-1)).toBe(glimpsed);
});
