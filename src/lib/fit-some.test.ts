// The view that has some of the nodes in it. The library is a fake that scales and limits as it does; what is seen then is
// for the browser specs.
import { expect, test } from "vitest";
import { fitter } from "./fit-some.ts";
import { boxOf, type Place, type Places } from "./layout/place.ts";
import { WHOLE } from "./measure.ts";
import { middleOf } from "./room.ts";
import {
  endAt,
  inLine,
  PADDING,
  rows,
  SCREEN,
  staged,
  zoomOf,
  type Seen,
} from "../../test/view-stage.ts";

// Those in the middle of the first row, some hundred pixels apart
const SOME = ["n1", "n2"];

// How far the nodes are inside the view, at the edge that is nearest
function margin({ it }: Seen, ids: readonly string[], view = SCREEN): number {
  const spots = new Map(ids.map((id) => [id, it.spot(id)!]));
  const { x, y } = boxOf(spots);
  return Math.min(x[0], y[0], view.width - x[1], view.height - y[1]);
}

const spread = (places: Places, by: number): Places =>
  new Map([...places].map(([id, { x, y }]) => [id, { x: by * x, y: by * y }]));

function twenty(options?: Parameters<typeof staged>[3]) {
  const { data, places } = rows(20);
  return { places, seen: staged(data, places, 10, options) };
}

test("the nodes are in view, away from its edges, and closer than the whole graph", () => {
  const { seen } = twenty();
  const whole = zoomOf(seen);
  seen.it.fitTo(SOME, true);
  expect(margin(seen, SOME)).toBeGreaterThanOrEqual(PADDING - 1e-6);
  expect(zoomOf(seen)).toBeGreaterThan(whole);
});

test("the same nodes give the same view from near and from far", () => {
  const { seen } = twenty();
  seen.it.fitTo(SOME, true);
  const first = seen.now();
  for (const times of [8, 1 / 30]) {
    seen.it.leave();
    seen.wheel(times);
    seen.it.fitTo(SOME, true);
    for (const side of ["x", "y", "ratio"] as const)
      expect(seen.now()[side]).toBeCloseTo(first[side], 10);
  }
});

test("one node is in the middle, as close as the view goes to it from the whole graph", () => {
  const { seen } = twenty();
  const { seen: other } = twenty();
  other.it.jumpTo("n7");
  // Its own name, however long, moves it out of the middle no more than a jump does
  const named = twenty({
    reach: () => [endAt(rows(20).places.get("n7")!, 350)],
  }).seen;
  named.it.fitTo(["n7"], true);
  const there = other.now();
  seen.it.fitTo(["n7"], true);
  for (const side of ["x", "y", "ratio"] as const) {
    expect(seen.now()[side]).toBeCloseTo(there[side], 6);
    expect(named.now()[side]).toBeCloseTo(there[side], 6);
  }
});

test("the nodes at the ends of the graph are seen from no further than the whole of it, also where names need room", () => {
  const { data, places } = inLine(18);
  const last = places.get("n17")!;
  const seen = staged(data, places, 10, {
    ends: () => [endAt(last, 100)],
    reach: () => [endAt(last, 300)],
  });
  const whole = zoomOf(seen);
  // From close to one end of it
  seen.wheel(8);
  seen.it.fitTo(["n0", "n17"], true);
  expect(zoomOf(seen)).toBeCloseTo(whole, 6);
  expect(margin(seen, ["n0", "n17"])).toBeGreaterThan(0);
  // As the whole has it, whose name there ends in view
  expect(seen.it.spot("n17")!.x + 100).toBeLessThanOrEqual(SCREEN.width);
  // Which has room for the names that show there
  expect(seen.it.spot("n17")!.x + 100).toBeLessThanOrEqual(SCREEN.width);
});

test.each([
  ["to the right", { x: 900, y: 0 }],
  ["to the left", { x: -900, y: 0 }],
  ["upwards", { x: 100, y: 900 }],
  ["downwards", { x: 100, y: -900 }],
])(
  "a node that was dragged out of the whole picture %s is in view with the others",
  (_, to) => {
    const { places, seen } = twenty();
    const far = new Map(places).set("n2", to);
    // The drag is the user's move: the view does not go to the whole graph anew, which would have the node in it
    seen.it.leave();
    seen.arrive(far, true);
    seen.it.fitTo(SOME, true);
    expect(margin(seen, SOME)).toBeGreaterThan(0);
  },
);

test("the names of these nodes have room beside them, and those of no other", () => {
  const { data, places } = rows(20);
  const asked: (readonly string[])[] = [];
  const seen = staged(data, places, 10, {
    reach: (ids) => {
      asked.push(ids);
      return [endAt(places.get("n2")!, 350)];
    },
  });
  seen.it.fitTo(SOME, true);
  expect(seen.it.spot("n2")!.x + 350).toBeLessThanOrEqual(SCREEN.width);
  expect(asked.flat().sort()).toEqual([...SOME].sort());
});

test("the names are asked for as large as they are where the view would be that close", () => {
  const { data, places } = rows(20);
  const asked: [zoom: number, ratio: number][] = [];
  const seen = staged(data, places, 10, {
    reach: (_, zoom, ratio) => {
      asked.push([zoom, ratio]);
      return [];
    },
  });
  const whole = zoomOf(seen);
  seen.it.fitTo(SOME, true);
  expect(asked).not.toHaveLength(0);
  for (const [zoom, ratio] of asked) expect(zoom * ratio).toBeCloseTo(whole, 6);
});

test("the view glides to them, unless it is to be still", () => {
  const { seen } = twenty();
  seen.it.fitTo(SOME, true);
  expect(seen.glides).toHaveLength(0);
  seen.it.fitTo(["n7", "n8"], false);
  expect(seen.glides).toHaveLength(1);
});

test("while the nodes move the view keeps these in it, until the user takes it", () => {
  const { places, seen } = twenty();
  seen.it.fitTo(SOME, true);
  for (const by of [1.5, 3]) {
    seen.move(spread(places, by));
    expect(margin(seen, SOME)).toBeGreaterThan(0);
    expect(seen.now().ratio).toBeLessThan(0.9);
  }
  seen.arrive(spread(places, 4), true);
  expect(margin(seen, SOME)).toBeGreaterThan(0);
  expect(seen.now().ratio).toBeLessThan(0.9);
  seen.it.leave();
  const left = seen.now();
  seen.move(places);
  seen.arrive(places, true);
  expect(seen.now()).toEqual(left);
});

test("in a graph that has changed the view waits for the nodes to arrive, and goes to them then", () => {
  const { places, seen } = twenty();
  seen.it.stay();
  seen.it.fitTo(SOME, false);
  const before = seen.glides.length;
  const wide = spread(places, 3);
  seen.move(wide);
  expect(seen.glides).toHaveLength(before);
  seen.arrive(wide);
  expect(seen.glides).toHaveLength(before + 1);
  expect(margin(seen, SOME)).toBeGreaterThan(0);
});

test("the edges of the whole view count for names until the view is sent elsewhere in a graph that has changed, and again once that is shown whole", () => {
  const { data, places } = rows(20);
  const wide = spread(places, 3);
  const asked: unknown[] = [];
  const seen = staged(data, places, 10, {
    reach: () => {
      asked.push(seen.it.middle());
      return [];
    },
  });
  const middle = middleOf(boxOf(places));
  seen.it.fitTo(SOME, true);
  expect(asked).toContainEqual(middle);
  seen.it.fit(places);
  seen.show(data, places);
  // The view is still that of the whole graph
  expect(seen.it.middle()).toEqual(middle);
  asked.length = 0;
  seen.it.fitTo(SOME, true);
  seen.arrive(wide, true);
  expect(asked.length).toBeGreaterThan(1);
  expect(asked.filter(Boolean)).toEqual([]);
  expect(seen.it.middle()).toBeUndefined();
  seen.it.fit(wide);
  expect(seen.it.middle()).toEqual(middleOf(boxOf(wide)));
});

test("a user who moves the view after a change leaves the edges of the whole view as they are for names, wherever it was", () => {
  const { data, places } = rows(20);
  const seen = staged(data, places, 10);
  const middle = middleOf(boxOf(places));
  seen.show(data, places);
  seen.it.press();
  seen.it.leave();
  expect(seen.it.middle()).toEqual(middle);
  seen.it.fitTo(SOME, true);
  seen.it.leave();
  expect(seen.it.middle()).toBeUndefined();
});

test("nodes that need the whole view leave it its edges for names, also once the graph has changed", () => {
  const { data, places } = rows(20);
  const seen = staged(data, places, 10);
  const middle = middleOf(boxOf(places));
  seen.it.fitTo([...places.keys()].slice(1), true);
  expect(seen.now()).toEqual(WHOLE);
  seen.show(data, places);
  expect(seen.it.middle()).toEqual(middle);
  // As from where it was sent before
  seen.it.fitTo(SOME, true);
  expect(seen.it.middle()).toBeUndefined();
  seen.it.fitTo([...places.keys()], true);
  expect(seen.it.middle()).toEqual(middle);
});

test("a glimpse of the whole graph has edges for names, also while the view is elsewhere in a graph that has changed", () => {
  const { data, places } = rows(20);
  const seen = staged(data, places, 10);
  seen.show(data, places);
  seen.it.fitTo(SOME, true);
  const wide = spread(places, 3);
  const back = seen.it.glimpse(wide);
  expect(seen.it.middle()).toEqual(middleOf(boxOf(wide)));
  back();
  expect(seen.it.middle()).toBeUndefined();
});

test("in a view of another size the nodes are fitted again, but not in one of the same, nor once the user has moved it", () => {
  const screen = { ...SCREEN };
  const { seen } = twenty({ screen });
  // How close these are seen goes by the shape of the view
  const apart = ["n0", "n4"];
  seen.it.fitTo(apart, false);
  const { length } = seen.glides;
  const before = seen.now();
  seen.it.resized();
  expect(seen.now()).toEqual(before);
  Object.assign(screen, { width: 2000, height: 300 });
  seen.it.resized();
  // As they are by a view that has had this size all along
  const { seen: fresh } = twenty({ screen });
  fresh.it.fitTo(apart, true);
  for (const side of ["x", "y", "ratio"] as const)
    expect(seen.now()[side]).toBeCloseTo(fresh.now()[side], 6);
  expect(margin(seen, apart, screen)).toBeGreaterThan(0);
  expect(seen.now().ratio).toBeLessThan(0.9);
  expect(seen.glides).toHaveLength(length);
  seen.it.leave();
  const left = seen.now();
  Object.assign(screen, SCREEN);
  seen.it.resized();
  expect(seen.now()).toEqual(left);
});

test("a click, which moves nothing, leaves the nodes fitted in a view of another size", () => {
  const screen = { ...SCREEN };
  // In two columns, so high that the width of the view hardly tells how large the whole is seen
  const { data } = rows(20);
  const places = new Map(
    data.nodes.map(({ id }, i) => [
      id,
      { x: 200 * (i % 2), y: -100 * Math.floor(i / 2) },
    ]),
  );
  const seen = staged(data, places, 10, { screen });
  const pair = ["n8", "n9"];
  seen.it.fitTo(pair, true);
  seen.it.press();
  seen.it.lift();
  Object.assign(screen, { width: 140, height: 600 });
  seen.it.resized();
  expect(margin(seen, pair, screen)).toBeGreaterThan(5);
});

test("another graph without one of them keeps the rest in view in another size", () => {
  const screen = { ...SCREEN };
  const { data, places } = rows(20);
  const seen = staged(data, places, 10, { screen });
  seen.it.fitTo(["n0", "n1", "n2"], true);
  const nodes = data.nodes.filter(({ id }) => id !== "n0");
  seen.replace({ ...data, nodes }, places);
  Object.assign(screen, { width: 300, height: 900 });
  seen.it.resized();
  expect(margin(seen, SOME, screen)).toBeGreaterThan(0);
  expect(seen.now().ratio).toBeLessThan(0.9);
});

test.each(["jumpTo", "glideTo"] as const)(
  "after %s, which goes to a node once, another size of the view leaves it",
  (method) => {
    const screen = { ...SCREEN };
    const { data, places } = rows(20);
    const seen = staged(data, places, 10, { screen });
    seen.it[method]("n7");
    const there = seen.now();
    seen.replace(data, spread(places, 2));
    Object.assign(screen, { width: 300, height: 900 });
    seen.it.resized();
    expect(seen.now()).toEqual(there);
  },
);

test("nodes that are not there, or none, leave the view as it is", () => {
  const { seen } = twenty();
  seen.wheel(2);
  const before = seen.now();
  seen.it.fitTo(["gone"], true);
  seen.it.fitTo([], true);
  expect(seen.now()).toEqual(before);
});

test("a view that the free edges fill shows the whole graph, as none of it can be shown closer", () => {
  const { seen } = twenty({ screen: { width: 2 * PADDING, height: 600 } });
  const whole = seen.now();
  seen.it.fitTo(SOME, true);
  expect(seen.now()).toEqual(whole);
});

test.each([
  { width: 0, height: 0 },
  { width: 50, height: 40 },
])(
  "a view of $width by $height, which has no room, is somewhere all the same",
  (view) => {
    const { seen } = twenty({ screen: view });
    seen.it.fitTo(SOME, true);
    const { x, y, ratio } = seen.now();
    expect([x, y, ratio].every(Number.isFinite)).toBe(true);
    expect(ratio).toBeGreaterThan(0);
  },
);

// The camera for two nodes, in a view of 1000 by 600 where the whole graph has one pixel to a unit, about the middle
function cameraFor(...nodes: [Place, Place]) {
  const sigma = {
    getDimensions: () => SCREEN,
    getGraph: () => ({
      getNodeAttributes: (key: string) => nodes[Number(key)],
    }),
    graphToFramedGraph: (place: Place) => place,
    framedGraphToViewport: ({ x, y }: Place) => ({ x: 500 + x, y: 300 - y }),
  };
  return fitter(sigma as never, { near: () => 0.5 }, () => [])(["0", "1"]);
}

// Both of each pair need more room with the space that is left free around them than the whole graph takes
test.each([
  ["left and right", { x: -500, y: 0 }, { x: 500, y: 0 }],
  ["lower and upper", { x: 0, y: -300 }, { x: 0, y: 300 }],
])(
  "nodes on the %s edges of the whole picture are seen in it",
  (_, one, other) => {
    expect(cameraFor(one, other)).toEqual(WHOLE);
  },
);

test.each([
  ["left", { x: -501, y: 0 }, { x: 500, y: 0 }],
  ["right", { x: -500, y: 0 }, { x: 501, y: 0 }],
  ["lower", { x: 0, y: -301 }, { x: 0, y: 300 }],
  ["upper", { x: 0, y: -300 }, { x: 0, y: 301 }],
])(
  "with a node beyond the %s edge of the whole picture the view goes further than that",
  (_, one, other) => {
    expect(cameraFor(one, other).ratio).toBeGreaterThan(1);
  },
);
