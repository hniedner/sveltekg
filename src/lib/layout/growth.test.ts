// What a graph that grows or shrinks looks like: the places after many steps, by layout.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { Drag } from "../drag.ts";
import { layOut, type LayoutName } from "./layout.ts";
import type { Place, Places } from "./place.ts";
import { Positions } from "./positions.ts";
import {
  crossings,
  distance,
  expansions,
  graph,
  median,
  spot,
  terminology,
} from "../../../test/graphs.ts";

// Runs what is still computed to its end; answers how many steps that took
function finish(positions: Positions): number {
  let steps = 0;
  while (positions.run) {
    positions.run.step();
    positions.follow();
    steps += 1;
  }
  return steps;
}

// Where the nodes of the data stand now
const standing = (positions: Positions, { nodes }: GraphData): Places =>
  new Map(nodes.map(({ id }) => [id, positions.of(id)!]));

function update(
  positions: Positions,
  data: GraphData,
  name: LayoutName,
  options: LayoutOptions = {},
) {
  const { fit } = positions.update(data, name, options);
  finish(positions);
  return { fit, places: standing(positions, data) };
}

// To a millionth, for comparing places that were shifted
const rounded = (places: Places) =>
  new Map(
    [...places].map(([id, { x, y }]) => [
      id,
      `${Math.round(x * 1e6) / 1e6 + 0} ${Math.round(y * 1e6) / 1e6 + 0}`,
    ]),
  );

// The layout of all the data, moved as a whole so that `anchor` is at `stood`
function around(
  data: GraphData,
  name: LayoutName,
  anchor: string,
  stood: Place,
  options: LayoutOptions = {},
): Places {
  const whole = layOut(data, name, options);
  const at = spot(whole)(anchor);
  return new Map(
    [...whole].map(([id, { x, y }]) => [
      id,
      { x: x - at.x + stood.x, y: y - at.y + stood.y },
    ]),
  );
}

const ids = "r a b c";
const edges = "a>r b>r c>r";
const small = graph(ids, edges);
// c gets three new neighbours, a two, r one
const opened = graph(
  `${ids} a1 a2 c1 c2 c3 w`,
  `${edges} a1>a a2>a c1>c c2>c c3>c w>r`,
);

test.each([
  [
    "hierarchy",
    "the most new neighbours, though others that got some come first",
    small,
    opened,
    "c",
  ],
  [
    "hierarchy",
    "the first in the data's order of two with as many new ones",
    small,
    graph(`${ids} c1 c2 a1 a2 w`, `c1>c c2>c ${edges} a1>a a2>a w>r`),
    "a",
  ],
  [
    "hierarchy",
    "the most lost neighbours when nothing is new",
    opened,
    graph(`${ids} a1 w`, `${edges} a1>a w>r`),
    "c",
  ],
  [
    "hierarchy",
    "a new neighbour, when another lost more",
    opened,
    graph(`${ids} a1 a2 w b1`, `${edges} a1>a a2>a w>r b1>b`),
    "b",
  ],
] as const)(
  "%s: the graph is laid out again, and what stays where it stood has %s",
  (name, _, from, to, anchor) => {
    const positions = new Positions();
    const before = update(positions, from, name).places;
    const after = update(positions, to, name);
    expect(after.fit).toBe(false);
    const wanted = around(to, name, anchor, spot(before)(anchor));
    expect(rounded(after.places)).toEqual(rounded(wanted));
  },
);

test("radial: the graph is laid out again, and what stays where it stood has the most new neighbours", () => {
  const positions = new Positions();
  const before = spot(update(positions, small, "radial").places);
  const { fit, places } = update(positions, opened, "radial");
  expect(fit).toBe(false);
  const stayed = small.nodes.filter(
    ({ id }) => distance(before(id), spot(places)(id)) < 1e-6,
  );
  expect(stayed.map(({ id }) => id)).toContain("c");
  expect(stayed).not.toHaveLength(small.nodes.length);
});

// Three nodes without a way to the centre stand on the last ring; many more that join them push that ring out
const apart = "d a b c e";
const many = Array.from({ length: 28 }, (_, i) => `f${i}`);
const ringed = graph(
  `d a b c ${many.slice(0, 14).join(" ")} e ${many.slice(14).join(" ")}`,
  "b>a c>a",
);

test("radial: when no node has a new or a lost neighbour, the middle of the earlier nodes stays", () => {
  const options = { center: ["a"] };
  const positions = new Positions();
  update(positions, graph(apart, "b>a c>a"), "radial", options);
  // The rings are round about a, which is their middle before and after
  expect(rounded(update(positions, ringed, "radial", options).places)).toEqual(
    rounded(layOut(ringed, "radial", options)),
  );
});

test("hierarchy: nodes that hang on none of the earlier ones move none of them", () => {
  const positions = new Positions();
  update(positions, small, "hierarchy");
  // By now the picture is not where a new layout would put it
  const before = update(positions, opened, "hierarchy").places;
  const more = graph(
    `${opened.nodes.map(({ id }) => id).join(" ")} x y`,
    `${edges} a1>a a2>a c1>c c2>c c3>c w>r x>y`,
  );
  const after = update(positions, more, "hierarchy").places;
  for (const [id, place] of rounded(before))
    expect(rounded(after).get(id)).toBe(place);
});

test("radial: the centre stays the node it was while that is there, also when others get more neighbours", () => {
  const hub = "a b c d";
  const spokes = "b>a c>a d>a";
  const first = graph(`${hub} b1 b2 b3 b4`, `${spokes} b1>b b2>b b3>b b4>b`);
  const second = graph(
    `${hub} b1 b2 b3 b4 c1 c2 c3 c4 c5`,
    `${spokes} b1>b b2>b b3>b b4>b c1>c c2>c c3>c c4>c c5>c`,
  );
  const gone = graph(
    "b c d b1 b2 b3 b4 c1 c2 c3 c4 c5",
    "b1>b b2>b b3>b b4>b c1>c c2>c c3>c c4>c c5>c",
  );
  const positions = new Positions();
  let before = update(positions, graph(hub, spokes), "radial").places;
  for (const [data, anchor, middle] of [
    [first, "b", "a"],
    [second, "c", "a"],
    // Without it the centre is chosen by the data again; b, c and d each lost one
    [gone, "b", "c"],
  ] as const) {
    const after = update(positions, data, "radial").places;
    const parents = positions.drawn!.parents!;
    // The one in the middle hangs on nothing, and its neighbours hang on it
    expect(parents.has(middle)).toBe(false);
    const near = data.edges.filter(({ target }) => target === middle);
    for (const { source } of near) expect(parents.get(source)).toBe(middle);
    const [is, was] = [spot(after)(anchor), spot(before)(anchor)];
    expect(distance(is, was)).toBeLessThan(1e-6);
    before = after;
  }
});

// The first is opened as in a browser of concepts; the others are larger by then
test.each([
  [10, 100, [1, 2, 3, 4, 5]],
  [30, 200, [1, 2, 3, 4]],
  [30, 200, [5, 6, 7, 8]],
  [100, 400, [1, 2]],
  [100, 400, [3, 4]],
])(
  "radial: while a graph of %i nodes is opened to %i, few nodes go far in any step (seeds %j)",
  (base, nodes, seeds) => {
    const far: number[] = [];
    for (const seed of seeds) {
      const at = expansions(base, 6, nodes, seed);
      const positions = new Positions();
      const options = { center: ["n0"] };
      let before = update(positions, at(base), "radial", options).places;
      for (let size = base + 6; size <= nodes; size += 6) {
        const { places } = update(positions, at(size), "radial", options);
        const moved = [...before].map(([id, place]) =>
          distance(place, spot(places)(id)),
        );
        // Further than from one ring to the next
        far.push(moved.filter((by) => by > 120).length / moved.length);
        before = places;
      }
    }
    // Steps in which more than half of them do. One of each graph is where its columns turn to rings
    const wild = far.filter((share) => share > 0.5).length;
    expect(wild / far.length).toBeLessThan(0.05);
  },
);

test.each([
  ["before", ["n0"]],
  ["after", ["n0"]],
])(
  "radial: new neighbours of a centre, %s the others in the data, do not swing the picture (centre %j)",
  (where, center) => {
    const { nodes, edges } = terminology(300);
    const positions = new Positions();
    const options = { center };
    const { places } = update(positions, { nodes, edges }, "radial", options);
    const added = Array.from({ length: 6 }, (_, i) => `new${i}`);
    const more = added.map((source) => ({ source, target: "n0" }));
    const next = update(
      positions,
      {
        nodes: [...nodes, ...added.map((id) => ({ id, label: id }))],
        edges: where === "before" ? [...more, ...edges] : [...edges, ...more],
      },
      "radial",
      options,
    );
    const far = nodes.filter(
      ({ id }) => distance(spot(places)(id), spot(next.places)(id)) > 120,
    );
    expect(far.length / nodes.length).toBeLessThan(0.5);
  },
);

test("radial: new neighbours of one of two centres turn few of the others by more than a twentieth of the way round", () => {
  const { nodes, edges } = terminology(300);
  const positions = new Positions();
  const options = { center: ["n0", "n7"] };
  const look = (data: GraphData) => {
    const at = spot(update(positions, data, "radial", options).places);
    const [a, b] = options.center.map(at);
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return nodes.map(({ id }) =>
      Math.atan2(at(id).y - middle.y, at(id).x - middle.x),
    );
  };
  const before = look({ nodes, edges });
  // All that hang on the first have to stand at its side, so the rings grow by a tenth
  const added = Array.from({ length: 6 }, (_, i) => `new${i}`);
  const after = look({
    nodes: [...nodes, ...added.map((id) => ({ id, label: id }))],
    edges: [...added.map((source) => ({ source, target: "n0" })), ...edges],
  });
  const far = after.filter(
    (angle, i) => Math.cos(angle - before[i]) < Math.cos(Math.PI / 10),
  );
  expect(far.length / nodes.length).toBeLessThan(0.1);
});

test("radial: a dragged node does not have the others turn with it", () => {
  const positions = new Positions();
  const options = { center: ["r"] };
  const before = update(positions, small, "radial", options).places;
  // Far off, across the centre from where it stood
  const { x, y } = spot(before)("b");
  positions.move("b", { x: -30 * x, y: -30 * y });
  const { places } = update(positions, opened, "radial", options);
  const direction = (all: Places, id: string) => {
    const [from, to] = [spot(all)("r"), spot(all)(id)];
    return Math.atan2(to.y - from.y, to.x - from.x);
  };
  const turn = direction(places, "a") - direction(before, "a");
  expect(Math.cos(turn)).toBeGreaterThan(0.7);
});

test.each([
  ["with one neighbour", graph("r a a1 a2 a3", "a>r a1>a a2>a a3>a"), []],
  ["with a neighbour that was dragged too", small, ["b"]],
] as const)(
  "radial: a centre %s that was dragged does not turn the others when a node is opened",
  (_, data, others) => {
    const positions = new Positions();
    const options = { center: ["r"] };
    const before = update(positions, data, "radial", options).places;
    const { x, y } = spot(before)("r");
    ["r", ...others].forEach((id, i) =>
      positions.move(id, { x: x + 40 - 700 * i, y: y + 900 }),
    );
    const last = data.nodes.at(-1)!.id;
    const more = graph(
      `${data.nodes.map(({ id }) => id).join(" ")} z1 z2 z3 z4 z5`,
      `${data.edges.map(({ source, target }) => `${source}>${target}`).join(" ")} z1>${last} z2>${last} z3>${last} z4>${last} z5>${last}`,
    );
    const { places } = update(positions, more, "radial", options);
    const free = data.nodes
      .map(({ id }) => id)
      .filter(
        (id) => id !== "r" && !(others as readonly string[]).includes(id),
      );
    const far = free.map((id) => distance(spot(before)(id), spot(places)(id)));
    expect(Math.max(...far)).toBeLessThan(120);
  },
);

test("radial: two edges to the only neighbour of a dragged centre count as one", () => {
  const family = "a>c a>c a1>a a2>a a3>a a4>a";
  const positions = new Positions();
  const look = (ids: string, edges: string) =>
    update(positions, graph(ids, edges), "radial", { center: ["c"] }).places;
  look("c b d e a a1 a2 a3 a4", `b>c d>c e>c ${family}`);
  // By now the picture is turned against a new layout
  const before = look("c a a1 a2 a3 a4", family);
  const { x, y } = spot(before)("c");
  positions.move("c", { x: x + 300, y: y + 300 });
  const after = look("c a a1 a2 a3 a4 z", `${family} z>a4`);
  const far = ["a", "a1", "a2", "a3", "a4"].map((id) =>
    distance(spot(before)(id), spot(after)(id)),
  );
  expect(Math.max(...far)).toBeLessThan(1);
});

test("radial: nodes opened away from the centre leave the first ring where it is, also after the centre was opened, or turn it by a hair where a branch needs room", () => {
  const positions = new Positions();
  const options = { center: ["n0"] };
  const { nodes, edges } = expansions(120, 6, 126, 1)(120);
  const added = (parent: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      source: `${parent}-${i}`,
      target: parent,
    }));
  const grown = (...more: GraphData["edges"][number][]) => ({
    nodes: [
      ...nodes,
      ...more.map(({ source }) => ({ id: source, label: source })),
    ],
    edges: [...more, ...edges],
  });
  const ring = (all: Places) => {
    const middle = spot(all)("n0");
    return ["n1", "n2", "n3"].map((id) => {
      const { x, y } = spot(all)(id);
      return [x - middle.x, y - middle.y].map(
        (value) => Math.round(value * 1e6) / 1e6 + 0,
      );
    });
  };
  const look = (data: GraphData) =>
    ring(update(positions, data, "radial", options).places);
  const first = look({ nodes, edges });
  expect(look(grown(...added("n9", 7)))).toEqual(first);
  const opened = look(grown(...added("n0", 2), ...added("n9", 7)));
  const further = [...added("n0", 2), ...added("n9", 7), ...added("n12", 5)];
  // A sixtieth of the way round, at 120 from the middle
  look(grown(...further)).forEach(([x, y], i) => {
    const moved = Math.hypot(x - opened[i][0], y - opened[i][1]);
    expect(moved).toBeLessThan(12);
  });
});

test("hierarchy: through many expansions every child stays beyond its parent, no two nodes share a place, and the expanded node stays", () => {
  const tree = expansions(40, 8, 400, 7);
  const options = { direction: "TB" as const };
  const positions = new Positions();
  let before = update(positions, tree(40), "hierarchy", options).places;
  const broken: string[] = [];
  for (let size = 48; size <= 400; size += 8) {
    const data = tree(size);
    const { fit, places } = update(positions, data, "hierarchy", options);
    const at = spot(places);
    if (fit) broken.push(`${size}: shown whole`);
    // The direction is top to bottom: a child above its parent
    for (const { source, target } of data.edges)
      if (at(source).y <= at(target).y)
        broken.push(`${size}: ${source} not before ${target}`);
    const taken = new Set(rounded(places).values());
    if (taken.size < size) broken.push(`${size}: two nodes on one place`);
    const expanded = data.edges[size - 2].target;
    if (distance(at(expanded), spot(before)(expanded)) > 1e-6)
      broken.push(`${size}: ${expanded} moved`);
    before = places;
  }
  expect(broken).toEqual([]);
});

test.each([
  ["grows", small, opened],
  ["shrinks", opened, small],
])(
  "force: when the graph %s, the nodes start where they stand, new ones near their neighbour, and a shorter run settles them",
  (_, from, to) => {
    const positions = new Positions();
    positions.update(from, "force", {});
    const whole = finish(positions);
    const before = standing(positions, from);

    expect(positions.update(to, "force", {}).fit).toBe(false);
    expect(positions.run).toBeDefined();
    const start = spot(standing(positions, to));
    const usual = median(
      from.edges.map(({ source, target }) =>
        distance(spot(before)(source), spot(before)(target)),
      ),
    );
    for (const { id } of to.nodes)
      if (before.has(id)) expect(start(id)).toEqual(before.get(id));
    for (const { source, target } of to.edges)
      if (!before.has(source))
        expect(distance(start(source), start(target))).toBeLessThan(usual);
    // The first step goes on from there
    positions.run?.step();
    positions.follow();
    const next = spot(standing(positions, to));
    for (const { id } of to.nodes)
      if (before.has(id))
        expect(distance(next(id), start(id))).toBeLessThan(usual);
    expect(finish(positions)).toBeLessThan(whole / 2);
  },
);

test("force: data that grow again while the short run is going on start from where the nodes are then", () => {
  const positions = new Positions();
  update(positions, small, "force");
  positions.update(opened, "force", {});
  expect(positions.run).toBeDefined();
  positions.run?.step();
  positions.follow();
  const then = standing(positions, opened);
  const more = graph(
    `${opened.nodes.map(({ id }) => id).join(" ")} b1`,
    `${edges} a1>a a2>a c1>c c2>c c3>c w>r b1>b`,
  );
  expect(positions.update(more, "force", {}).fit).toBe(false);
  expect(positions.run).toBeDefined();
  const now = spot(standing(positions, more));
  for (const [id, place] of then) expect(now(id)).toEqual(place);
});

// A graph opened step by step from 100 to 400 nodes under the force layout
let grown: ReturnType<typeof grow> | undefined;
function grow() {
  const tree = expansions(100, 20, 400, 1);
  const positions = new Positions();
  let data = tree(100);
  let { places } = update(positions, data, "force");
  const moves: number[] = [];
  for (let size = 120; size <= 400; size += 20) {
    const next = update(positions, tree(size), "force").places;
    const length = median(
      data.edges.map(({ source, target }) =>
        distance(spot(places)(source), spot(places)(target)),
      ),
    );
    moves.push(
      median(
        data.nodes.map(
          ({ id }) => distance(spot(places)(id), spot(next)(id)) / length,
        ),
      ),
    );
    data = tree(size);
    places = next;
  }
  return { data, places, moves };
}

test("force: after many small steps the edges cross at most twice as often as when laid out at once", () => {
  const { data, places } = (grown ??= grow());
  expect(crossings(data, places)).toBeLessThanOrEqual(
    2 * crossings(data, layOut(data, "force", {})),
  );
}, 60_000);

test("force: in each step half of the earlier nodes move less than 1.2 times a usual edge", () => {
  const { moves } = (grown ??= grow());
  expect(Math.max(...moves)).toBeLessThan(1.2);
});

const dragged = { x: 1234, y: -567 };
const more = graph(
  `${opened.nodes.map(({ id }) => id).join(" ")} c4 c5`,
  `${edges} a1>a a2>a c1>c c2>c c3>c w>r c4>c c5>c`,
);

test("hierarchy: a dragged node stays through growth while the rest is laid out around the anchor", () => {
  const positions = new Positions();
  let stood = spot(update(positions, small, "hierarchy").places)("c");
  positions.move("b", dragged);
  for (const data of [opened, more]) {
    const { places } = update(positions, data, "hierarchy");
    const whole = around(data, "hierarchy", "c", stood);
    const wanted = new Map(whole).set("b", dragged);
    expect(rounded(places)).toEqual(rounded(wanted));
    stood = spot(places)("c");
  }
});

test("radial: a dragged node stays through growth while the rest is laid out around the anchor", () => {
  const positions = new Positions();
  const stood = spot(update(positions, small, "radial").places)("c");
  positions.move("b", dragged);
  for (const data of [opened, more]) {
    const at = spot(update(positions, data, "radial").places);
    expect(at("b")).toEqual(dragged);
    expect(distance(at("c"), stood)).toBeLessThan(1e-6);
  }
});

test("hierarchy: a dragged node that is expanded is its own place", () => {
  const positions = new Positions();
  update(positions, small, "hierarchy");
  positions.move("c", dragged);
  const { places } = update(positions, opened, "hierarchy");
  const wanted = around(opened, "hierarchy", "c", dragged);
  expect(rounded(places)).toEqual(rounded(wanted));
});

test("radial: a dragged node that is expanded is its own place", () => {
  const positions = new Positions();
  const stood = spot(update(positions, small, "radial").places)("c");
  positions.move("c", dragged);
  const at = spot(update(positions, opened, "radial").places);
  expect(at("c")).toEqual(dragged);
  // What comes with it is about where it was dropped, not where it stood
  for (const id of ["c1", "c2", "c3"])
    expect(distance(at(id), dragged)).toBeLessThan(distance(at(id), stood));
});

test.each(["force", "concentric", "grid"] as const)(
  "%s: a dragged node stays through growth",
  (name) => {
    const positions = new Positions();
    update(positions, small, name);
    positions.move("b", dragged);
    for (const data of [opened, more])
      expect(update(positions, data, name).places.get("b")).toEqual(dragged);
  },
);

test("hierarchy: data that grow under a drag do not end it", () => {
  const positions = new Positions();
  update(positions, small, "hierarchy");
  const drag = new Drag(positions, "b", spot(standing(positions, small))("b"));
  drag.to(dragged);
  update(positions, opened, "hierarchy");
  expect(drag.to({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
});

test("a node that was dragged under one layout is free in the next, also when that one grows", () => {
  const positions = new Positions();
  update(positions, small, "grid");
  positions.move("b", dragged);
  const before = update(positions, small, "hierarchy").places;
  expect(rounded(update(positions, opened, "hierarchy").places)).toEqual(
    rounded(around(opened, "hierarchy", "c", spot(before)("c"))),
  );
});

test.each(["force", "hierarchy", "radial", "concentric", "grid"] as const)(
  "%s: once forgotten, the picture depends on the data alone, whatever was dragged and grown before",
  (name) => {
    const positions = new Positions();
    update(positions, small, name);
    positions.move("b", dragged);
    // c has the most neighbours by now, and r had when the graph was first shown
    update(positions, more, name);
    positions.forget();
    expect(update(positions, more, name)).toEqual(
      update(new Positions(), more, name),
    );
  },
);

// As the drawing takes it: what begins with a change is asked for once, and frames move the nodes
const all = (positions: Positions, data: GraphData) =>
  rounded(standing(positions, data));

test("a glide starts where the nodes stood, new ones where their neighbour does, and ends at the layout", () => {
  const still = new Positions();
  update(still, small, "hierarchy");
  const end = update(still, opened, "hierarchy").places;

  const positions = new Positions();
  const before = update(positions, small, "hierarchy").places;
  expect(positions.settle(false)).toBe(false);
  positions.update(opened, "hierarchy", {});
  expect(positions.moving).toBeDefined();
  expect(positions.settle(false)).toBe(true);
  const start = spot(standing(positions, opened));
  for (const [id, place] of before) expect(start(id)).toEqual(place);
  expect(start("c1")).toEqual(before.get("c"));
  expect(start("a2")).toEqual(before.get("a"));

  positions.glide(0.3);
  const way = spot(standing(positions, opened));
  const part =
    distance(way("c1"), start("c1")) / distance(end.get("c1")!, start("c1"));
  expect(part).toBeGreaterThan(0.05);
  expect(part).toBeLessThan(0.5);
  // Asked again, as with another style, it does not start again
  expect(positions.settle(false)).toBe(false);
  expect(positions.of("c1")).toEqual(way("c1"));

  positions.glide(1);
  expect(positions.moving).toBeUndefined();
  expect(all(positions, opened)).toEqual(rounded(end));
});

test("a node dragged during a glide stays with the pointer, and the others arrive", () => {
  const positions = new Positions();
  update(positions, small, "hierarchy");
  positions.update(opened, "hierarchy", {});
  const end = new Map(standing(positions, opened));
  positions.settle(false);
  positions.glide(0.3);
  positions.move("a", dragged);
  positions.glide(0.6);
  expect(positions.of("a")).toEqual(dragged);
  positions.glide(1);
  expect(all(positions, opened)).toEqual(rounded(end.set("a", dragged)));
});

test("a change during a glide starts from where the nodes are", () => {
  const positions = new Positions();
  update(positions, small, "hierarchy");
  positions.update(opened, "hierarchy", {});
  positions.settle(false);
  positions.glide(0.4);
  const then = all(positions, opened);
  positions.update(more, "hierarchy", {});
  positions.settle(false);
  for (const [id, place] of then)
    expect(all(positions, more).get(id)).toBe(place);
});

test.each(["hierarchy", "radial", "force"] as const)(
  "%s: without motion all is at its end when the change is drawn",
  (name) => {
    const positions = new Positions();
    update(positions, small, name);
    positions.update(opened, name, {});
    expect(positions.settle(true)).toBe(true);
    expect(positions.moving).toBeUndefined();
    const moved = new Positions();
    update(moved, small, name);
    moved.update(opened, name, {});
    moved.settle(false);
    finish(moved);
    moved.glide(1);
    expect(all(positions, opened)).toEqual(all(moved, opened));
  },
);

test.each(["hierarchy", "radial", "force", "concentric", "grid"] as const)(
  "%s: the same graph in new objects and another order moves nothing, dragged or not",
  (name) => {
    const positions = new Positions();
    update(positions, small, name);
    update(positions, opened, name);
    positions.settle(true);
    positions.move("b", dragged);
    const before = all(positions, opened);
    const again = {
      nodes: opened.nodes
        .map((node) => ({ ...node, label: "other" }))
        .reverse(),
      edges: opened.edges.map((edge) => ({ ...edge })).reverse(),
    };
    expect(positions.update(again, name, {}).fit).toBe(false);
    expect(positions.moving).toBeUndefined();
    expect(all(positions, opened)).toEqual(before);
  },
);

test("a node that was dragged and is gone is placed as a new one when it comes back", () => {
  const positions = new Positions();
  update(positions, opened, "hierarchy");
  positions.move("w", dragged);
  update(positions, small, "hierarchy");
  expect(update(positions, opened, "hierarchy").places.get("w")).not.toEqual(
    dragged,
  );
});

test.each([[[]], [["unknown"]]])(
  "radial: with the center %j, which names no node, the centre stays the node it was",
  (center) => {
    const hub = "a b c d";
    const spokes = "b>a c>a d>a";
    const grown = graph(`${hub} b1 b2 b3 b4`, `${spokes} b1>b b2>b b3>b b4>b`);
    const positions = new Positions();
    update(positions, graph(hub, spokes), "radial", { center });
    update(positions, grown, "radial", { center });
    // Still in the middle: its neighbours hang on it
    const over = ["b", "c", "d"].map((id) => positions.drawn!.parents!.get(id));
    expect(over).toEqual(["a", "a", "a"]);
  },
);

test("hierarchy: an edge that gets another type ranks by that, and under force it moves nothing", () => {
  const options = { direction: "BT" as const, hierarchyTypes: ["is_a"] };
  const first = graph("a b c", "a>b:is_a b>c:is_a c>b:other a>c:other");
  const second = graph("a b c", "a>b:other b>c:other c>b:is_a a>c:is_a");
  const positions = new Positions();
  update(positions, first, "hierarchy", options);
  const at = spot(update(positions, second, "hierarchy", options).places);
  expect(at("b").y).toBeGreaterThan(at("c").y);
  expect(at("c").y).toBeGreaterThan(at("a").y);

  const other = new Positions();
  update(other, first, "force", options);
  other.update(second, "force", options);
  expect(other.moving).toBeUndefined();
});

test("force: without motion a graph that has become large settles in frames, behind the notice, and does not stop the page", () => {
  const tree = expansions(40, 20, 1240, 1);
  const positions = new Positions();
  update(positions, tree(40), "force");
  positions.update(tree(1240), "force", {});
  expect(positions.settle(true)).toBe(true);
  expect(positions.moving).toBeDefined();
});

test("a node whose id is empty is expanded as any other", () => {
  const nodes = (ids: string[]) => ids.map((id) => ({ id, label: id }));
  const first = {
    nodes: nodes(["r", "", "b"]),
    edges: [
      { source: "", target: "r" },
      { source: "b", target: "r" },
    ],
  };
  const second = {
    nodes: nodes(["r", "", "b", "x", "y"]),
    edges: [
      ...first.edges,
      { source: "x", target: "" },
      { source: "y", target: "" },
    ],
  };
  const positions = new Positions();
  const before = update(positions, first, "hierarchy").places.get("")!;
  const after = update(positions, second, "hierarchy").places.get("")!;
  expect(distance(before, after)).toBeLessThan(1e-6);
});
