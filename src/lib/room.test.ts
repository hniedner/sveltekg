// The room a graph has in its view: the scale it is shown whole at, what is left free for the labels beside it, and by
// how much its nodes and the closest view follow. Asked through the view, over a fake of the drawing library.
import { expect, test } from "vitest";
import type { Places } from "./layout/place.ts";
import {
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
import { withRoom } from "./room.js";

/** The graph in other units, and elsewhere */
const drawnAt = ({ data, places }: Shape, scale: number, by = 0): Shape => ({
  data,
  places: new Map(
    [...places].map(([id, { x, y }]) => [
      id,
      { x: x * scale + by, y: y * scale + by },
    ]),
  ),
});
const upright = ({ data, places }: Shape): Shape => ({
  data,
  places: new Map([...places].map(([id, { x, y }]) => [id, { x: y, y: x }])),
});

function expectSameSpots(seen: Seen, wanted: Seen) {
  const spots = seen.it.spots();
  expect(spots.size).toBeGreaterThan(0);
  for (const [id, { x, y }] of wanted.it.spots()) {
    expect(spots.get(id)!.x).toBeCloseTo(x, 3);
    expect(spots.get(id)!.y).toBeCloseTo(y, 3);
  }
}

const BESIDE_WIDTH = (PADDING * SCREEN.width) / SCREEN.height;
const ROW = { left: BESIDE_WIDTH, right: BESIDE_WIDTH, top: 300, bottom: 300 };
const COLUMN = { left: 500, right: 500, top: PADDING, bottom: PADDING };
test.each([
  ["a row", inLine(5), 1, ROW],
  ["a row in tiny units", inLine(5), 1e-9, ROW],
  ["a column", upright(inLine(5)), 1, COLUMN],
  ["a column in tiny units", upright(inLine(5)), 1e-9, COLUMN],
])(
  "%s is shown whole as long as the view has room for it",
  (_, shape, scale, wanted) => {
    const { data, places } = drawnAt(shape, scale);
    const now = margins(staged(data, places));
    for (const edge of ["left", "right", "top", "bottom"] as const)
      expect(now[edge]).toBeCloseTo(wanted[edge], 2);
  },
);

test("one node alone has a unit's height around it, in which its neighbours come to stand", () => {
  const { data, places } = inLine(1);
  expect(zoomOf(staged(data, places))).toBeCloseTo(
    SCREEN.height - 2 * PADDING,
    6,
  );
});

test("a graph whose nodes have no room is given none for its labels, in whatever units it is", () => {
  // 47 px between neighbours, which need 50
  const shape = inLine(20);
  const tiny = drawnAt(shape, 1e-9);
  const ends = beside(tiny, () => 200);
  const seen = staged(tiny.data, tiny.places, 10, { ends });
  expect(seen.it.hasRoom()).toBe(false);
  expectSameSpots(seen, staged(shape.data, shape.places));
});

test("a graph's nodes are drawn as large, and seen as close, wherever it stands", () => {
  const [here, there] = [0, 1e5].map((by) => {
    const { data, places } = drawnAt(rows(10_000), 1, by);
    const { it, now } = staged(data, places);
    const share = it.share(1);
    it.zoom(100, true);
    return [share, now().ratio];
  });
  expect(there[0]).toBeCloseTo(here[0], 6);
  expect(there[1]).toBeCloseTo(here[1], 6);
});

test.each([1, 100])(
  "nodes that get closer for the labels beside them are drawn smaller, and still count as having room (units of %i)",
  (scale) => {
    const shape = drawnAt(SHAPED["with just room for its nodes"], scale);
    const { data, places } = shape;
    const seen = staged(data, places, 10, { ends: beside(shape, () => 130) });
    const share = (zoomOf(seen) * scale) / 50;
    expect(share).toBeLessThan(0.99);
    expect(seen.it.share()).toBeCloseTo(share, 6);
    expect(seen.it.hasRoom()).toBe(true);
  },
);

test("nodes with exactly the room they need have it whatever the labels beside them take", () => {
  // 50 px between neighbours, and the numbers lose a digit here and there
  const shape = inLine(19);
  const { data, places } = shape;
  const without = Array.from({ length: 60 }, (_, i) => 20 + 3 * i).filter(
    (long) => {
      const ends = beside(shape, () => long);
      return !staged(data, places, 10, { ends }).it.hasRoom();
    },
  );
  expect(without).toEqual([]);
});

test("a view that was too small for anything knows of the room once it is larger", () => {
  const { data, places } = SHAPED["wider than the view"];
  const screen = { width: 2 * PADDING, height: 384 };
  const { it } = staged(data, places, 10, { screen });
  expect(it.hasRoom()).toBe(false);
  // The user has moved it, so it is not fitted again
  it.leave();
  Object.assign(screen, SCREEN);
  it.resized();
  expect(it.hasRoom()).toBe(true);
});

test("after a glimpse of the whole graph its nodes are as large as before", () => {
  const { data, places } = rows(2500);
  const seen = staged(data, places);
  const grown = isolated(2501);
  const there = new Map([...places, ["n2500", { x: 50_000, y: 0 }]]);
  seen.show(grown, there);
  const share = seen.it.share(1);
  const back = seen.it.glimpse(there);
  expect(seen.it.share(1)).toBeLessThan(share / 2);
  back();
  expect(seen.it.share(1)).toBe(share);
});

test("the wheel comes as close as a changed graph allows right away", () => {
  const { data, places, a, b } = rows(10_000);
  const few = { nodes: [data.nodes[0], data.nodes.at(-1)!], edges: [] };
  const { wheel, show, apart } = staged(few, places);
  show(data, places);
  wheel(1000);
  expect(apart(a, b)).toBeCloseTo(160, 6);
});

test("a graph that is measured again as it was gives the view no other limit, for which all would be drawn once more", () => {
  const { data, places } = rows(10_000);
  const { it, limits } = staged(data, places);
  const before = [...limits];
  it.measure(10);
  expect(limits).toEqual(before);
});

// Each two nodes of a row so close together
const paired = (places: Places, apart: number): Places =>
  new Map(
    [...places].map(([id, { x, y }], i) => [
      id,
      { x: i % 2 === 0 ? x : x - 80 + apart, y },
    ]),
  );

test("a view that is sent to a node while the graph settles comes as close as the nodes need by then", () => {
  const { data, places } = rows(2500);
  const { it, now, move } = staged(data, places);
  move(paired(places, 8));
  it.jumpTo("n0");
  expect(now().ratio).toBeLessThan(1 / 20);
  expect(it.share(now().ratio)).toBeCloseTo(1, 6);
});

test("a view that follows a node has another limit only where it could not come close enough", () => {
  const { data, places } = rows(10_000);
  const { it, limits, move } = staged(data, places);
  it.jumpTo("n0");
  const before = [...limits];
  for (const apart of [70, 60, 50]) move(paired(places, apart));
  expect(limits).toEqual(before);
});

const WIDE = SHAPED["wider than the view"];
const RIGHT = Math.max(...[...WIDE.places.values()].map(({ x }) => x));
const wideWith = (ends: Ends) => staged(WIDE.data, WIDE.places, 10, { ends });
const WHOLE = zoomOf(wideWith(() => []));
// How often the labels are asked for is held down, so that a search without an end fails
function counted(ends: Ends) {
  let asked = 0;
  return {
    asked: () => asked,
    ends: (whole: number) => {
      asked += 1;
      if (asked > 500) throw new Error("the labels are asked for without end");
      return ends(whole);
    },
  };
}

test("a label that shows from the zoom of the whole graph on has room", () => {
  const all = beside(WIDE, ordinary);
  const seen = wideWith((whole) =>
    all(whole).map((end) => ({ ...end, from: whole })),
  );
  const end = lastEnd(seen, WIDE, all, WHOLE);
  expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
  expect(end).toBeGreaterThan(SCREEN.width - 40);
});

test("a graph whose longest label shows no more once there is room for it looks as without that label", () => {
  const others = beside(WIDE, () => 66);
  const { ends } = counted((whole) => [
    ...others(whole),
    ...(whole > 0.98 * WHOLE ? [{ x: RIGHT, reach: 160, from: 0 }] : []),
  ]);
  const wanted = wideWith(others);
  expect(margins(wanted).right).toBeGreaterThan(BESIDE_WIDTH + 10);
  expectSameSpots(wideWith(ends), wanted);
});

test("where the longest label shows until the graph is somewhat smaller, the graph is that much smaller and hardly more", () => {
  const limit = 0.92 * WHOLE;
  const { ends } = counted((whole) => [
    ...beside(WIDE, () => 66)(whole),
    ...(whole > limit ? [{ x: RIGHT, reach: 160, from: 0 }] : []),
  ]);
  const zoom = zoomOf(wideWith(ends));
  expect(zoom).toBeLessThanOrEqual(limit * (1 + 1e-9));
  expect(zoom).toBeGreaterThan(0.995 * limit);
});

test("the labels, of which each choice takes long, are asked for a few times to find their room", () => {
  const plain = counted(beside(WIDE, ordinary));
  wideWith(plain.ends);
  expect(plain.asked()).toBeGreaterThan(0);
  expect(plain.asked()).toBeLessThanOrEqual(4);
  // The more room there is the longer the label that shows
  const growing = counted((whole) => [
    { x: RIGHT, reach: 100 + 500 * (WHOLE / whole - 1), from: 0 },
  ]);
  wideWith(growing.ends);
  expect(growing.asked()).toBeLessThanOrEqual(20);
});

test("a label that is longer than a narrow view has room for is given as much as any may have", () => {
  const screen = { width: 240, height: 300 };
  const shape = ranks(20, 100);
  const { data, places } = shape;
  const before = staged(data, places, 4, { screen });
  expect(before.it.share()).toBe(1);
  const ends = beside(shape, () => 200);
  const seen = staged(data, places, 4, { screen, ends });
  const more = margins(seen, screen).right - margins(before, screen).right;
  expect(more).toBeLessThanOrEqual(screen.width / 3 + 1e-6);
  expect(more).toBeGreaterThan(0.6 * (screen.width / 3));
});

test.each([
  [1, 1],
  [7, 3],
  [12, 5],
])(
  "a label of the first node that just ends inside the view takes no room, in a graph of %i by %i",
  (wide, high) => {
    const box: Parameters<typeof withRoom>[0] = { x: [0, wide], y: [0, high] };
    const view = { width: 240, height: 300 };
    const ends = () => [{ x: 0, reach: 206, from: 0 }];
    expect(withRoom(box, view, ends).x[1]).toBeCloseTo(wide, 6);
  },
);
