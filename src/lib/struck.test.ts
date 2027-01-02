// Where the strokes of a line stand that does not hold: on it and on no other one, whatever else ends at its nodes, and
// at the size of the page on any screen. What they look like: site/browser/relation-marks.spec.ts
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { graph } from "../../test/graphs.ts";
import type { GraphData } from "./data.ts";
import { middleOf } from "./edge-line.ts";
import {
  Keys,
  putNode,
  putNodes,
  restyle,
  toGraph,
  type DrawnGraph,
} from "./graph.ts";
import { runsOf } from "./layout/drawn.ts";
import { arrange } from "./layout/layout.ts";
import { fetched } from "./layout/loaded.ts";
import type { Place, Places } from "./layout/place.ts";
import { striking } from "./struck.ts";
import { resolveStyles } from "./style.ts";
import type { GraphStyle, LayoutOptions } from "./types.ts";

beforeAll(() => fetched("hierarchy"));
afterEach(() => void vi.unstubAllGlobals());

const graphStyle: GraphStyle = { edgeTypes: { excludes: { mark: "struck" } } };
const [WIDTH, HEIGHT] = [1000, 600];
const onScreen = ({ x, y }: Place) => ({ x: WIDTH / 2 + x, y: HEIGHT / 2 - y });

// `excluded`: the edge that does not hold, as "a>b"; the last of those between the same nodes
const dataOf = (ids: string, edges: string, excluded: string): GraphData => {
  const data = graph(ids, edges);
  const last = data.edges.findLastIndex(
    ({ source, target }) => `${source}>${target}` === excluded,
  );
  return {
    ...data,
    edges: data.edges.map((edge, i) => ({
      ...edge,
      type: i === last ? "excludes" : "has",
    })),
  };
};

/** Draws the strokes of a graph, and answers with the canvas and the ends of each of them */
function drawn(shown: DrawnGraph, data: GraphData) {
  const ends: Place[] = [];
  const at = (x: number, y: number) => void ends.push({ x, y });
  const context = new Proxy<Record<string, unknown>>(
    { moveTo: at, lineTo: at },
    { get: (of, name: string) => of[name] ?? (() => undefined) },
  );
  const canvas = document.createElement("canvas");
  canvas.getContext = (() => context) as unknown as typeof canvas.getContext;
  const listeners: (() => void)[] = [];
  const sigma = {
    getGraph: () => shown,
    getDimensions: () => ({ width: WIDTH, height: HEIGHT }),
    graphToViewport: onScreen,
    getNodeState: () => ({}),
    getEdgeState: () => ({}),
    createCanvas: () => canvas,
    on: (name: string, listener: () => void) =>
      name === "afterRender" && listeners.push(listener),
  };
  const strike = striking(
    sigma as unknown as Parameters<typeof striking>[0],
    () => 1,
    (styles) => styles,
  );
  strike(resolveStyles(data, { graphStyle }));
  listeners.forEach((draw) => draw());
  return { canvas, ends };
}

function graphOf(
  data: GraphData,
  places: Places,
  style = graphStyle,
  runOf = runsOf(data, {}),
) {
  const styles = resolveStyles(data, { graphStyle: style });
  return toGraph(data, styles, places, new Keys(), {
    runOf,
    sight: { ground: "light", share: 1 },
  });
}

const middle = (ends: readonly Place[]): Place => ({
  x: ends.reduce((sum, { x }) => sum + x, 0) / ends.length,
  y: ends.reduce((sum, { y }) => sum + y, 0) / ends.length,
});

// How far a place is from the line that does not hold, and from the nearest of the others
function away(shown: DrawnGraph, from: Place) {
  const all = shown.mapEdges((_, edge, _s, _t, source, target) => {
    const [a, b] = [onScreen(source), onScreen(target)];
    const far = Array.from({ length: 401 }, (_, i) => {
      const { x, y } = middleOf(a, b, edge, i / 400);
      return Math.hypot(x - from.x, y - from.y);
    });
    return { isOwn: edge.edge.type === "excludes", far: Math.min(...far) };
  });
  const [own, others] = [true, false].map((which) =>
    Math.min(
      ...all.filter(({ isOwn }) => isOwn === which).map(({ far }) => far),
    ),
  );
  return { own, others };
}

// The strokes reach seven pixels to each side. Between two ranks lines may be nearer to each other than that,
// wherever one looks
const [REACH, HALF_WAY] = [7, 4];

test.each<[string, string, string, string, number]>([
  ["the only one at its target", "m p q r", "m>p m>q m>r", "m>p", REACH],
  ["the only one at its source", "m p x y", "m>p x>p y>p", "m>p", REACH],
  [
    "the only one upwards from its source, which has others below it",
    "m p x y c d e f",
    "m>p x>p y>p c>m d>m e>m f>m",
    "m>p",
    REACH,
  ],
  [
    "one of several at both ends",
    "d1 d2 d3 f1 f2 f3 f4 f5 f6",
    "d1>f1 d2>f1 d3>f1 d1>f2 d1>f3 d2>f4 d2>f5 d3>f6",
    "d2>f1",
    HALF_WAY,
  ],
  [
    "one of several at both ends, and crossed half way",
    "d1 d2 d3 f1 f2 f3",
    "d1>f1 d1>f3 d2>f1 d2>f2 d2>f3 d3>f1 d3>f3",
    "d2>f1",
    HALF_WAY,
  ],
  [
    "beside another one between the same nodes",
    "a b c",
    "a>b a>b c>b",
    "a>b",
    REACH,
  ],
])(
  "in a hierarchy the strokes of a line that is %s are on that line and on no other",
  (_, ids, edges, excluded, least) => {
    const data = dataOf(ids, edges, excluded);
    for (const direction of [
      "BT",
      "RL",
    ] satisfies LayoutOptions["direction"][]) {
      const laid = arrange(data, "hierarchy", { direction });
      const shown = graphOf(data, laid.places, graphStyle, runsOf(data, laid));
      const { ends } = drawn(shown, data);
      expect(ends).toHaveLength(4);
      const { own, others } = away(shown, middle(ends));
      expect(own).toBeLessThan(1);
      expect(others).toBeGreaterThan(least);
    }
  },
);

// Each of them comes from the middle of its node, and is beside the other soon after (path-one.ts)
test("in a crowded hierarchy the strokes of lines beside others between the same nodes are on no other line", () => {
  const near: string[] = [];
  for (const seed of Array.from({ length: 80 }, (_, i) => i + 1)) {
    let at = seed * 7919;
    const next = () => (at = (at * 16807) % 2147483647) / 2147483647;
    const count = 4 + Math.floor(next() * 12);
    const ids = Array.from({ length: count }, (_, i) => `n${i}`);
    const pairs = ids.slice(1).flatMap((id, i) => {
      const from = [0, 1].map(() => ids[Math.floor(next() * (i + 1))]);
      return [...new Set(from)].map((source) => ({ source, target: id }));
    });
    const twins = pairs.filter(() => next() < 0.5);
    const typed = (type: string) => (edge: (typeof pairs)[number]) => ({
      ...edge,
      type,
    });
    const data: GraphData = {
      nodes: ids.map((id) => ({ id, label: id })),
      edges: [...pairs.map(typed("has")), ...twins.map(typed("excludes"))],
    };
    const laid = arrange(data, "hierarchy", {});
    const shown = graphOf(data, laid.places, graphStyle, runsOf(data, laid));
    const lines = shown.mapEdges((key, edge, _s, _t, source, target) => ({
      ...{ key, isStruck: edge.edge.type === "excludes" },
      points: Array.from({ length: 401 }, (_, i) =>
        middleOf(onScreen(source), onScreen(target), edge, i / 400),
      ),
    }));
    const { ends } = drawn(shown, data);
    lines
      .filter(({ isStruck }) => isStruck)
      .forEach(({ key }, i) => {
        const { x, y } = middle(ends.slice(4 * i, 4 * i + 4));
        const far = lines
          .filter((line) => line.key !== key)
          .flatMap(({ points }) =>
            points.map((place) => Math.hypot(place.x - x, place.y - y)),
          );
        if (Math.min(...far) < 1) near.push(`${seed}: ${Math.min(...far)}`);
      });
  }
  expect(near).toEqual([]);
});

// Between a and b, which have other lines too, one that does not hold
const JOINED = "a>b a>c d>b";
const at = (x: number, y: number) => ({ x, y });
const PLACES = {
  ...{ a: at(-200, 0), b: at(200, 0), c: at(-300, 80), d: at(300, 80) },
  // A line between other nodes that crosses it half way
  ...{ x: at(0, 100), y: at(0, -100) },
};

test("in a graph of many lines strokes keep off a line that crosses theirs, whose nodes are others", () => {
  const far = Array.from({ length: 130 }, (_, i) => `f${i}`);
  const data = dataOf(
    `a b c d x y hub ${far.join(" ")}`,
    `${JOINED} x>y ${far.map((id) => `${id}>hub`).join(" ")}`,
    "a>b",
  );
  const places = new Map([
    ...Object.entries(PLACES),
    ["hub", at(0, 280)],
    ...far.map((id, i) => [id, at(3 * i - 200, 290)] as const),
  ]);
  const shown = graphOf(data, places);
  const { own, others } = away(shown, middle(drawn(shown, data).ends));
  expect(own).toBeLessThan(1);
  expect(others).toBeGreaterThan(REACH);
});

test("of two lines between the same nodes that both go round the strokes are on the one that does not hold", () => {
  const data = dataOf("a b", "a>b a>b", "a>b");
  const places = new Map([
    ["a", at(0, 100)],
    ["b", at(0, -100)],
  ]);
  const round = () => ({ line: { round: 0.5 } });
  const shown = graphOf(data, places, graphStyle, round);
  const { own, others } = away(shown, middle(drawn(shown, data).ends));
  expect(own).toBeLessThan(1);
  expect(others).toBeGreaterThan(REACH);
});

test.each([50, 60, 80, 100])(
  "on a line of %i pixels that others cross and join the strokes are clear of both nodes, or in the middle",
  (long) => {
    const data = dataOf(
      "a b c d x1 y1 x2 y2 x3 y3",
      `${JOINED} x1>y1 x2>y2 x3>y3`,
      "a>b",
    );
    const crossing = [0.4, 0.6, 0.8].flatMap((share, i) => [
      [`x${i + 1}`, at(share * long, 60)] as const,
      [`y${i + 1}`, at(share * long, -60)] as const,
    ]);
    const places = new Map([
      ...crossing,
      ["a", at(0, 0)],
      ["b", at(long, 0)],
      ["c", at(-60, 90)],
      ["d", at(long + 60, 90)],
    ]);
    const { ends } = drawn(graphOf(data, places), data);
    const { x } = middle(ends);
    const [first, last] = [x - WIDTH / 2, WIDTH / 2 + long - x];
    // A radius of 10, and the strokes about 8 to each side
    if (Math.abs(first - last) > 0.01)
      expect(Math.min(first, last)).toBeGreaterThan(18);
    else expect(first).toBeCloseTo(long / 2);
  },
);

test("a mark that is given to lines that are drawn has the names of nodes chosen anew, to keep off its strokes", () => {
  const data = dataOf("a b c d", JOINED, "a>b");
  const shown = graphOf(data, new Map(Object.entries(PLACES)), {});
  const marked = resolveStyles(data, { graphStyle });
  expect(restyle(shown, marked)).toBe(true);
  expect(restyle(shown, marked)).toBe(false);
});

test("a node that is moved without another place for the strokes leaves the lines alone", () => {
  const data = dataOf("a b c d", JOINED, "a>b");
  const shown = graphOf(data, new Map(Object.entries(PLACES)));
  const heard = vi.fn();
  shown.on("eachEdgeAttributesUpdated", heard);
  putNode(shown, new Keys().of("a"), at(-201, 0));
  expect(heard).not.toHaveBeenCalled();
});

// A line between other nodes, out of the way
const ASIDE = { ...PLACES, x: at(600, 100), y: at(600, -100) };
const KEYS = () => {
  const keys = new Keys();
  "a b c d x y".split(" ").forEach((id) => keys.of(id));
  return keys;
};

test.each<[string, (data: GraphData) => DrawnGraph]>([
  [
    "one of its nodes is put across it",
    (data) => {
      const shown = graphOf(data, new Map(Object.entries(ASIDE)));
      putNode(shown, KEYS().of("x"), PLACES.x);
      putNode(shown, KEYS().of("y"), PLACES.y);
      return shown;
    },
  ],
  [
    "the nodes move",
    (data) => {
      const shown = graphOf(data, new Map(Object.entries(ASIDE)));
      putNodes(shown, new Map(Object.entries(PLACES)));
      return shown;
    },
  ],
  [
    "the mark is given to it once it is drawn",
    (data) => {
      const shown = graphOf(data, new Map(Object.entries(PLACES)), {});
      restyle(shown, resolveStyles(data, { graphStyle }));
      return shown;
    },
  ],
])("strokes keep off a line that crosses theirs when %s", (_, shownAs) => {
  const data = dataOf("a b c d x y", `${JOINED} x>y`, "a>b");
  const shown = shownAs(data);
  const { own, others } = away(shown, middle(drawn(shown, data).ends));
  expect(own).toBeLessThan(1);
  expect(others).toBeGreaterThan(REACH);
});

test.each([
  ["circle", 2],
  ["square", 2],
  ["square", 32],
  ["triangle", 8],
] as const)(
  "between two nodes with the shape %s and %i pixels between them the line has its strokes, in the middle",
  (shape, gap) => {
    const data = dataOf("a b", "a>b", "a>b");
    const size = 40;
    const places = new Map([
      ["a", { x: 0, y: 0 }],
      ["b", { x: 2 * size + gap, y: 0 }],
    ]);
    const shown = graphOf(data, places, {
      ...graphStyle,
      node: { shape, size },
    });
    const { ends } = drawn(shown, data);
    expect(ends).toHaveLength(4);
    expect(middle(ends).x).toBeCloseTo(WIDTH / 2 + size + gap / 2);
  },
);

test("on a screen with more pixels than the page has, the canvas is as large as the drawing on the page", () => {
  vi.stubGlobal("devicePixelRatio", 2);
  const data = dataOf("a b", "a>b", "a>b");
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 200, y: 0 }],
  ]);
  const { canvas } = drawn(graphOf(data, places), data);
  expect([canvas.width, canvas.height]).toEqual([2 * WIDTH, 2 * HEIGHT]);
  expect([canvas.style.width, canvas.style.height]).toEqual([
    `${WIDTH}px`,
    `${HEIGHT}px`,
  ]);
});
