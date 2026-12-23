// The radial layout: children stand beyond their parent, on rings that keep their size and room.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { layOut } from "./layout.ts";
import { boxOf, type Place, type Places } from "./place.ts";
import {
  distance,
  graph,
  median,
  random,
  spot,
  terminology,
} from "../../../test/graphs.ts";

const TURN = 2 * Math.PI;
// Between two rings, and at least between two nodes along one
const GAP = 120;
const ROOM = 60;

const angle = ({ x, y }: Place) => Math.atan2(y, x);

// The way round from one angle to another, the short one: from -half a turn to half a turn
const way = (from: number, to: number) => {
  const turn = (((to - from) % TURN) + TURN) % TURN;
  return turn > Math.PI ? turn - TURN : turn;
};

// How far round from a direction a place stands, in rooms of its ring
const rooms = (from: Place | number, place: Place) =>
  Number(
    (
      (way(typeof from === "number" ? from : angle(from), angle(place)) *
        Math.hypot(place.x, place.y)) /
      ROOM
    ).toFixed(3),
  ) + 0;

const names = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}${i}`);

/** A tree in few words: `parent: child child`, a line each, from the root down */
function tree(...lines: string[]): GraphData {
  const families = lines.map((line) => line.split(/:? /));
  return graph(
    [families[0][0], ...families.flatMap(([, ...ids]) => ids)].join(" "),
    families
      .flatMap(([parent, ...ids]) => ids.map((id) => `${id}>${parent}`))
      .join(" "),
  );
}

const family = (parent: string, children: readonly string[]) =>
  `${parent}: ${children.join(" ")}`;

const lay = (data: GraphData, ...center: string[]) =>
  layOut(data, "radial", { center });

interface Ring {
  readonly ids: readonly string[];
  readonly radius: number;
}

// What the data say of each node, without a layout: its ring, and the parent that reaches it first
function read({ nodes, edges }: GraphData, center: readonly string[]) {
  const near = new Map(nodes.map(({ id }) => [id, [] as string[]]));
  for (const { source, target } of edges) {
    near.get(source)!.push(target);
    near.get(target)!.push(source);
  }
  const parent = new Map<string, string>();
  const seen = new Set(center);
  const groups = [[...center]];
  for (const group of groups) {
    const next: string[] = [];
    for (const from of group)
      for (const id of near.get(from)!)
        if (!seen.has(id)) {
          seen.add(id);
          parent.set(id, from);
          next.push(id);
        }
    if (next.length > 0) groups.push(next);
  }
  const rest = nodes.map(({ id }) => id).filter((id) => !seen.has(id));
  let radius = center.length === 1 ? -GAP : -GAP / 2;
  const ring = (ids: readonly string[]): Ring => {
    const needed = ids.length === 1 ? 0 : (ids.length * ROOM) / TURN;
    radius = Math.max(radius + GAP, needed);
    return { ids, radius };
  };
  const rings = groups.map(ring);
  return {
    parent,
    rings,
    // The first that goes round
    even: center.length === 1 && rings.length > 1 ? 1 : 0,
    apart: rest.length > 0 ? ring(rest) : undefined,
  };
}

// The nodes of a ring as one meets them going round, each with the way to the next
function goingRound(places: Places, { ids }: Ring) {
  const at = spot(places);
  const round = ids
    .map((id) => ({ id, turn: angle(at(id)) }))
    .sort((a, b) => a.turn - b.turn);
  return round.map(({ id, turn }, i) => {
    const next = round[(i + 1) % round.length].turn;
    return {
      id,
      turn,
      gap: i + 1 < round.length ? next - turn : next - turn + TURN,
    };
  });
}

const uneven = (places: Places, ring: Ring) =>
  goingRound(places, ring)
    .filter(({ gap }) => Math.abs(gap - TURN / ring.ids.length) > 1e-6)
    .map(({ id }) => `${id} is not spread evenly`);

// The families of a ring as one meets them, a family once for each run it stands in
function runs(ids: readonly string[], parent: ReadonlyMap<string, string>) {
  const parents = ids.map((id) => parent.get(id)!);
  const starts = parents.filter((it, i) => it !== parents.at(i - 1));
  return starts.length > 0 ? starts : parents.slice(0, 1);
}

// Whether both name the same in the same order round a circle, from wherever
const sameRound = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length &&
  b.every((id, i) => id === a[(a.indexOf(b[0]) + i) % a.length]);

// Where the rings are not what they were before children stood beside their parent, or a family is torn apart
function misshapen(data: GraphData, center: readonly string[]): string[] {
  const places = lay(data, ...center);
  const { rings, parent, even, apart } = read(data, center);
  const at = spot(places);
  const wrong = [...rings, ...(apart ? [apart] : [])].flatMap((ring) => [
    ...ring.ids
      .filter(
        (id) =>
          !(Math.abs(Math.hypot(at(id).x, at(id).y) - ring.radius) < 1e-6),
      )
      .map((id) => `${id} is not on its ring`),
    ...goingRound(places, ring)
      .filter(
        ({ gap }) => ring.ids.length > 1 && gap * ring.radius < ROOM - 1e-6,
      )
      .map(({ id }) => `${id} has too little room`),
  ]);
  const orders = rings.map((ring) =>
    goingRound(places, ring).map(({ id }) => id),
  );
  orders.slice(1).forEach((ids, i) => {
    const found = runs(ids, parent);
    const parents = orders[i].filter((id) => found.includes(id));
    if (!sameRound(found, parents))
      wrong.push(`the families of ring ${i + 1} do not stand as their parents`);
  });
  wrong.push(...uneven(places, rings[even]));
  if (apart) wrong.push(...uneven(places, apart));
  return wrong;
}

// The nodes that could stand closer to their parent: they are not straight beyond it, and have room on that side
function strayed(data: GraphData, center: readonly string[]): string[] {
  const places = lay(data, ...center);
  const { rings, parent, even } = read(data, center);
  const at = spot(places);
  return rings.slice(even + 1).flatMap((ring) => {
    const round = goingRound(places, ring);
    return round.flatMap(({ id, turn, gap }, i) => {
      const off = way(turn, angle(at(parent.get(id)!)));
      const free = off > 0 ? gap : round.at(i - 1)!.gap;
      return Math.abs(off) > 1e-6 && free * ring.radius > ROOM + 1e-3
        ? [`${id} could be closer to its parent`]
        : [];
    });
  });
}

const hubs = names("p", 12);
// A chain of single nodes under one, so long that radial has rings. It moves none that stands further in
const chain = (from: string) => {
  const ids = [from, ...names("t", 100)];
  return ids.slice(1).map((id, i) => `${ids[i]}: ${id}`);
};
const scattered = (): GraphData => {
  const next = random(5);
  const pick = () => `n${Math.floor(next() * 300)}`;
  return graph(
    names("n", 300).join(" "),
    Array.from({ length: 330 }, () => `${pick()}>${pick()}`).join(" "),
  );
};

// By name: the data, and the nodes in the middle
const GRAPHS: Record<string, [GraphData, string[]]> = {
  "a terminology of 300": [terminology(300), ["n0"]],
  "a terminology of 2,000": [terminology(2000), ["n0"]],
  "a terminology round two centres": [terminology(300), ["n7", "n3"]],
  "a graph with cycles, loops and parts out of reach": [scattered(), ["n1"]],
  "a ring with one large family": [
    tree(
      family("hub", names("p", 10)),
      ...names("p", 10).map((id, i) =>
        family(id, names(`${id}-`, i === 4 ? 90 : 1)),
      ),
    ),
    ["hub"],
  ],
  "a node with a thousand children, three with thirty of their own": [
    tree(
      family("hub", hubs),
      "p1: x y",
      family("p6", names("c", 1000)),
      ...["c0", "c1", "c999"].map((id) => family(id, names(`${id}-`, 30))),
    ),
    ["hub"],
  ],
};

test.each(Object.keys(GRAPHS))(
  "%s: the rings keep their radii and room, families stand in one run each in the order of their parents, and the first and the unreachable are spread evenly",
  (name) => {
    expect(misshapen(...GRAPHS[name])).toEqual([]);
  },
);

test.each(Object.keys(GRAPHS))(
  "%s: every node stands as close to its parent as the room on its ring allows",
  (name) => {
    expect(strayed(...GRAPHS[name])).toEqual([]);
  },
);

test("an only child stands straight beyond its parent, and several side by side about its direction", () => {
  const data = tree(
    family("hub", hubs),
    "p2: a",
    "p5: b c d",
    "p11: e f",
    "c: g",
    "g: h",
    ...chain("h"),
  );
  const at = spot(lay(data, "hub"));
  const beyond = (parent: string, ...ids: string[]) =>
    ids.map((id) => rooms(at(parent), at(id))).sort((a, b) => a - b);
  expect({
    a: beyond("p2", "a"),
    bcd: beyond("p5", "b", "c", "d"),
    ef: beyond("p11", "e", "f"),
    g: beyond("c", "g"),
    h: beyond("g", "h"),
  }).toEqual({ a: [0], bcd: [-1, 0, 1], ef: [-0.5, 0.5], g: [0], h: [0] });
});

test.each(hubs.map((one, i) => [one, hubs[(i + 1) % hubs.length]]))(
  "two families that want the same room, those of %s and %s, share it evenly, wherever on the ring they are",
  (one, other) => {
    const [ones, others] = [names("a", 6), names("b", 6)];
    const at = spot(
      lay(
        tree(
          family("hub", hubs),
          family(one, ones),
          family(other, others),
          ...chain("a0"),
        ),
        "hub",
      ),
    );
    const apart = way(angle(at(one)), angle(at(other)));
    const between = angle(at(one)) + apart / 2;
    const stand = (ids: string[]) =>
      ids
        .map((id) => Math.sign(apart) * rooms(between, at(id)))
        .sort((a, b) => a - b);
    expect({ one: stand(ones), other: stand(others) }).toEqual({
      one: [-5.5, -4.5, -3.5, -2.5, -1.5, -0.5],
      other: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5],
    });
  },
);

test("two rings without any room to spare are turned so that each parent is at the middle of its children", () => {
  const parents = names("p", 40);
  const data = tree(
    family("hub", parents),
    ...parents.map((id) => family(id, [`${id}-a`, `${id}-b`])),
  );
  const at = spot(lay(data, "hub"));
  const wrong = parents.filter((id) => {
    const pair = [`${id}-a`, `${id}-b`].map((child) =>
      rooms(at(id), at(child)),
    );
    return Math.min(...pair) !== -0.5 || Math.max(...pair) !== 0.5;
  });
  expect(wrong).toEqual([]);
});

test("a node with two parents stands beyond the one that reaches it first", () => {
  const { nodes, edges } = tree(family("hub", hubs), "p3: x", ...chain("x"));
  // First in the data, but p4 comes after p3 on the ring
  const data = { nodes, edges: [{ source: "x", target: "p4" }, ...edges] };
  const at = spot(lay(data, "hub"));
  expect(rooms(at("p3"), at("x"))).toBe(0);
});

test("with two centres each one's neighbours stand on its side", () => {
  const tail = names("t", 100);
  const data = graph(
    `p q a b c ${tail.join(" ")}`,
    `a>p b>p c>q ${tail.map((id, i) => `${id}>${i ? tail[i - 1] : "c"}`).join(" ")}`,
  );
  const at = spot(lay(data, "p", "q"));
  expect(
    ["a", "b"].map((id) => rooms(at("p"), at(id))).sort((a, b) => a - b),
  ).toEqual([-0.5, 0.5]);
  expect(rooms(at("q"), at("c"))).toBe(0);
});

test("nodes out of reach move none of the others, however many they are", () => {
  const data = tree("hub: a b c", "a: d", "b: e f g h");
  const alone = names("alone", 500).map((id) => ({ id, label: id }));
  const places = lay({ ...data, nodes: [...alone, ...data.nodes] }, "hub");
  for (const [id, place] of lay(data, "hub"))
    expect(places.get(id)).toEqual(place);
});

test("a chain of 10,000 is a straight line from its one end", () => {
  const ids = names("n", 10000);
  const data = graph(
    ids.join(" "),
    ids
      .slice(1)
      .map((id, i) => `n${i}>${id}`)
      .join(" "),
  );
  const at = spot(lay(data, "n0"));
  const out = at("n1");
  const wrong = ids.filter(
    (id, i) => !(distance(at(id), { x: out.x * i, y: out.y * i }) < 1e-3),
  );
  expect(wrong).toEqual([]);
  expect(Math.hypot(out.x, out.y)).toBeCloseTo(GAP);
});

// How far a point is from the line between two others
function away(point: Place, a: Place, b: Place): number {
  const [x, y] = [b.x - a.x, b.y - a.y];
  const along = ((point.x - a.x) * x + (point.y - a.y) * y) / (x * x + y * y);
  const share = Math.min(1, Math.max(0, along));
  return distance(point, { x: a.x + share * x, y: a.y + share * y });
}

// How well a picture reads: the share of edges that pass by a node that is not theirs, and how far a usual node is
// from the nearest other for the size of the whole
function legibility({ edges }: GraphData, places: Places) {
  const at = spot(places);
  const all = [...places];
  const through = edges.filter(({ source, target }) => {
    const [from, to] = [at(source), at(target)];
    return all.some(
      ([id, place]) =>
        id !== source && id !== target && away(place, from, to) < 10,
    );
  });
  const nearest = all.map(([id, place]) =>
    all.reduce(
      (least, [other, there]) =>
        other === id ? least : Math.min(least, distance(place, there)),
      Infinity,
    ),
  );
  const { x, y } = boxOf(places);
  return {
    through: through.length / edges.length,
    apart: median(nearest) / Math.hypot(x[1] - x[0], y[1] - y[0]),
  };
}

// The rings with their nodes spread evenly, all from the same angle
const spread = (rings: readonly Ring[]): Places =>
  new Map(
    rings.flatMap(({ ids, radius }) =>
      ids.map((id, i): [string, Place] => {
        const turn = (i * TURN) / ids.length;
        return [id, { x: radius * Math.cos(turn), y: radius * Math.sin(turn) }];
      }),
    ),
  );

test.each([500, 2000])(
  "in a terminology of %i nodes fewer edges pass by a foreign node than on evenly spread rings, and the nodes are as far apart",
  (size) => {
    const data = terminology(size);
    const count = new Map<string, number>();
    for (const id of data.edges.flatMap(({ source, target }) => [
      source,
      target,
    ]))
      count.set(id, (count.get(id) ?? 0) + 1);
    const [hub] = [...count].reduce((best, each) =>
      each[1] > best[1] ? each : best,
    );
    const even = legibility(data, spread(read(data, [hub]).rings));
    const found = legibility(data, layOut(data, "radial", {}));
    expect(found.apart).toBeGreaterThanOrEqual(even.apart);
    expect(found.through).toBeLessThan(even.through);
  },
);
