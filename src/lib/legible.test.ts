// How large things are drawn, how close the view comes, by how far apart the nodes are on the screen, and what room the
// labels have beside a graph that is shown whole. The drawing library is a fake that scales and limits as it does
// (test/view-stage.ts); what is drawn is for the browser specs.
import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { toGraph } from "./graph.ts";
import { ForceRun } from "./layout/force.ts";
import { layOut } from "./layout/layout.ts";
import type { Places } from "./layout/place.ts";
import { closestAt, keepSingles, radiusAt, shareAt } from "./legible.ts";
import { resolveStyles } from "./style.ts";
import type { view } from "./view.ts";
import { distance, graph, median, terminology } from "../../test/graphs.ts";
import {
  BESIDE,
  beside,
  inLine,
  isolated,
  lastEnd,
  margins,
  ordinary,
  PADDING,
  ranks,
  rows,
  SCREEN,
  SHAPED,
  staged,
  zoomOf,
  type Ends,
  type Seen,
  type Shape,
} from "../../test/view-stage.ts";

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

test.each(Object.entries(SHAPED))(
  "a graph with room, shown whole, has its labels end inside the view, a little from the edge: %s",
  (_, shape) => {
    const { data, places } = shape;
    const before = staged(data, places);
    expect(before.it.share()).toBe(1);
    // By what is missing they would be cut
    const ends = beside(shape, (i) =>
      Math.max(ordinary(i), margins(before).right + i),
    );
    const whole = zoomOf(before);
    expect(lastEnd(before, shape, ends, whole)).toBeGreaterThan(SCREEN.width);
    const seen = staged(data, places, 10, { ends });
    const end = lastEnd(seen, shape, ends, whole);
    expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
    // And the graph is no smaller than that needs
    expect(end).toBeGreaterThan(SCREEN.width - 40);
  },
);

test.each(Object.entries(SHAPED))(
  "the nodes stay as far from the top and the bottom as without labels, and inside the margin at the left: %s",
  (_, shape) => {
    const { data, places } = shape;
    const before = margins(staged(data, places));
    const ends = beside(shape, () => before.right + 20);
    const now = margins(staged(data, places, 10, { ends }));
    expect(now.right).toBeGreaterThan(before.right + 10);
    for (const edge of ["top", "bottom"] as const)
      expect(now[edge]).toBeGreaterThanOrEqual(before[edge] - 1e-6);
    // What is free there is taken before the graph gets smaller
    expect(now.left).toBeGreaterThanOrEqual(BESIDE - 1e-6);
    if (before.left > BESIDE + 20) expect(now.top).toBeCloseTo(before.top, 6);
  },
);

test("in a narrow view at most a third of the width goes to the labels", () => {
  const screen = { width: 360, height: 384 };
  const shape = ranks(20, 100);
  const { data, places } = shape;
  const before = staged(data, places, 4, { screen });
  expect(before.it.share()).toBe(1);
  const ends = beside(shape, () => 200);
  const seen = staged(data, places, 4, { screen, ends });
  const more = margins(seen, screen).right - margins(before, screen).right;
  expect(more).toBeLessThanOrEqual(120 + 1e-6);
  // Most of it is given
  expect(more).toBeGreaterThan(72);
});

test("a label that shows only from closer than the whole is given no room", () => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  const before = staged(data, places);
  const all = beside(shape, ordinary);
  const ends: Ends = (whole) =>
    all(whole).map((end) => ({ ...end, from: 1.1 * whole }));
  const seen = staged(data, places, 10, { ends });
  expect(seen.it.spots()).toEqual(before.it.spots());
});

test("where a label shows no more once there is room for another, those that do show end inside", () => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  const whole = zoomOf(staged(data, places));
  const right = Math.max(...[...places.values()].map(({ x }) => x));
  // At the right edge a long label shows from just below the whole; the others show from far away
  const ends: Ends = (now) => [
    ...beside(shape, (i) => 60 + i)(now),
    { x: right, reach: 160, from: 0.97 * now },
  ];
  const seen = staged(data, places, 10, { ends });
  const end = lastEnd(seen, shape, ends, whole);
  expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
  expect(end).toBeGreaterThan(SCREEN.width - 160);
});

test.each<[string, Shape]>([
  ["a crowd", rows(2500)],
  // 47 px between neighbours, which need 50
  ["a graph that has nearly room", inLine(20)],
])("%s is shown whole as it is without labels", (_, shape) => {
  const { data, places } = shape;
  const before = staged(data, places);
  expect(before.it.share()).toBeLessThan(1);
  const ends = beside(shape, () => 200);
  const { it } = staged(data, places, 10, { ends });
  expect(it.spots()).toEqual(before.it.spots());
});

const REACHED: Record<string, (seen: Seen, at: Places) => void> = {
  "shown whole again after a zoom": (seen, at) => {
    seen.move(at);
    seen.it.zoom(3, true);
    seen.it.pan(0.2, 0, true);
    seen.it.fit(at);
  },
  "laid out anew": (seen, at) => {
    seen.move(at);
    seen.it.fit(at);
  },
  "at the end of a layout that settles": (seen, at) => {
    seen.move(at);
    seen.arrive(at);
  },
};
test.each(Object.entries(REACHED))(
  "the labels end inside the view of a graph %s",
  (_, reach) => {
    const shape = SHAPED["wider than the view"];
    const { data, places } = shape;
    // Where the nodes are first: as wide as high, with all labels inside
    const first = ranks(60, 210).places;
    const whole = zoomOf(staged(data, places));
    const ends = beside(shape, ordinary);
    const seen = staged(data, first, 10, { ends });
    reach(seen, places);
    const end = lastEnd(seen, shape, ends, whole);
    expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
    expect(end).toBeGreaterThan(SCREEN.width - 40);
  },
);

test.each([
  ["glides to where its labels have room", false],
  ["is there at once for who prefers no motion", true],
])("a graph that has settled in view %s", (_, still) => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  let isArrived = false;
  const all = beside(shape, ordinary);
  const seen = staged(data, ranks(60, 210).places, 10, {
    ends: (whole) => (isArrived ? all(whole) : []),
  });
  seen.move(places);
  const before = seen.it.spots();
  isArrived = true;
  seen.arrive(places, still);
  expect(seen.it.spots()).not.toEqual(before);
  expect(seen.glides).toHaveLength(still ? 0 : 1);
  // It begins with what was seen
  for (const [id, { x, y }] of seen.glides[0] ?? []) {
    expect(x).toBeCloseTo(before.get(id)!.x, 6);
    expect(y).toBeCloseTo(before.get(id)!.y, 6);
  }
});

test("a graph with just room for its nodes looks the same each time it is shown whole", () => {
  const shape = SHAPED["with just room for its nodes"];
  const { data, places } = shape;
  const ends = beside(shape, ordinary);
  const { it } = staged(data, places, 10, { ends });
  const first = it.spots();
  expect(first).not.toEqual(staged(data, places).it.spots());
  it.fit(places);
  expect(it.spots()).toEqual(first);
  it.follow(places, true);
  expect(it.spots()).toEqual(first);
});

test("in a view of another size a graph that is shown whole has its labels inside too, and one the user has moved stays", () => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  const ends = beside(shape, ordinary);
  // As a drawing that is hidden at first
  const screen = { width: 1, height: 1 };
  const seen = staged(data, places, 10, { screen, ends });
  const whole = zoomOf(staged(data, places));
  Object.assign(screen, SCREEN);
  seen.it.resized();
  const end = lastEnd(seen, shape, ends, whole);
  expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
  expect(end).toBeGreaterThan(SCREEN.width - 40);
  seen.it.zoom(1, true);
  const zoomed = seen.now();
  Object.assign(screen, { width: 700 });
  seen.it.resized();
  expect(seen.now()).toEqual(zoomed);
});

test("a graph that is laid out from high to wide has the room it has when it is shown at first", () => {
  const { data, places } = inLine(18);
  const high = new Map([...places].map(([id, { x }]) => [id, { x: 0, y: x }]));
  const asked: boolean[] = [];
  const seen: Seen = staged(data, high, 10, {
    ends: () => {
      // The labels ask while the graph is being fitted. At first there is nothing to ask yet
      if (hears) asked.push(seen.it.hasRoom());
      return [];
    },
  });
  const hears = true;
  expect(seen.it.share()).toBeLessThan(1);
  seen.move(places);
  seen.it.fit(places);
  expect(asked).not.toContain(false);
  expect(asked.length).toBeGreaterThan(0);
  expect(seen.it.share()).toBe(1);
  expect(seen.it.hasRoom()).toBe(true);
});

test.each<[string, Shape]>([
  [
    "of two nodes",
    {
      data: isolated(2),
      places: new Map([
        ["n0", { x: 0, y: 0 }],
        ["n1", { x: 20, y: 100 }],
      ]),
    },
  ],
  ["of one node", inLine(1)],
])(
  "in a narrow view a graph %s moves to the left for a label, as far as that needs",
  (_, shape) => {
    const { data, places } = shape;
    const screen = { width: 360, height: 500 };
    const ends = beside(shape, () => 200);
    const before = staged(data, places, 10, { screen });
    const seen = staged(data, places, 10, { screen, ends });
    const free = margins(seen, screen);
    expect(free.right).toBeGreaterThanOrEqual(214 + 2);
    expect(free.right).toBeLessThan(214 + 40);
    expect(free.left).toBeGreaterThanOrEqual(PADDING - 1e-6);
    // No smaller
    expect(free.top).toBeCloseTo(margins(before, screen).top, 6);
  },
);

test.each([
  [300, 200],
  [360, 384],
])(
  "in a view of %i by %i one node moves to the left for its label",
  (width, height) => {
    const screen = { width, height };
    const shape = inLine(1);
    const { data, places } = shape;
    const ends = beside(shape, () => 150);
    const free = margins(staged(data, places, 10, { screen, ends }), screen);
    expect(free.right).toBeGreaterThanOrEqual(164 + 2);
    expect(free.right).toBeLessThan(180 + 0.01);
  },
);

test("a view that was sent to a node while the graph settled stays as close when that ends", () => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  let isArrived = false;
  const all = beside(shape, ordinary);
  const seen = staged(data, places, 10, {
    ends: (whole) => (isArrived ? all(whole) : []),
  });
  seen.it.jumpTo("n4");
  seen.move(places);
  const before = zoomOf(seen);
  isArrived = true;
  seen.arrive(places);
  expect(zoomOf(seen)).toBeCloseTo(before, 6);
});

test("a graph that needs no room glides nowhere when it has settled, also where the last step has moved it", () => {
  const { data, places } = inLine(1);
  const seen = staged(data, places);
  seen.move(places);
  seen.arrive(new Map([["n0", { x: 2, y: 1 }]]));
  expect(seen.glides).toEqual([]);
  expect(seen.it.spot("n0")!.x).toBeCloseTo(SCREEN.width / 2, 3);
});

test("a graph that only has to move for its labels when it has settled glides there too", () => {
  const shape = SHAPED["higher than the view"];
  const { data, places } = shape;
  let isArrived = false;
  const seen = staged(data, places, 10, {
    ends: (whole) =>
      isArrived ? beside(shape, () => margins(first).right + 20)(whole) : [],
  });
  const first = staged(data, places);
  seen.move(places);
  isArrived = true;
  seen.arrive(places);
  expect(seen.glides).toHaveLength(1);
});

test("other labels or styles do not move a graph that was shown whole, until it is shown whole again", () => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  let ends = beside(shape, () => 40);
  const seen = staged(data, places, 10, { ends: (whole) => ends(whole) });
  const before = seen.it.spots();
  ends = beside(shape, ordinary);
  seen.it.measure(10);
  expect(seen.it.spots()).toEqual(before);
  seen.it.fit(places);
  const whole = zoomOf(staged(data, places));
  expect(lastEnd(seen, shape, ends, whole)).toBeLessThanOrEqual(
    SCREEN.width - 2,
  );
});

test.each([
  ["no size, as one that is hidden", 0],
  ["less than its margins", 40],
  ["just its margins", 60],
])("in a view of %s the nodes still have finite places", (_, width) => {
  const shape = SHAPED["wider than the view"];
  const { data, places } = shape;
  const { it, now } = staged(data, places, 10, {
    screen: { width, height: 384 },
    ends: beside(shape, ordinary),
  });
  expect(Object.values(now()).every(Number.isFinite)).toBe(true);
  expect(
    [...it.spots().values()].every(
      ({ x, y }) => Number.isFinite(x) && Number.isFinite(y),
    ),
  ).toBe(true);
});

test("a node that is not singled out is told its own size, however little of it is drawn", () => {
  const { size } = keepSingles(
    () => 0.02,
    () => true,
    () => undefined,
  );
  const data = graph("n0");
  const places = new Map([["n0", { x: 0, y: 0 }]]);
  const drawn = toGraph(data, resolveStyles(data, {}), places);
  const state = {
    isHovered: false,
    selected: false,
    spotlit: false,
    muted: false,
  };
  expect(drawn.mapNodes((_, node) => size(node, state))).toEqual([10]);
});
