// The room a graph has in its view: the scale it is shown whole at, what is left free for the labels beside it, and by
// how much its nodes and the closest view follow. Asked through the view, over a fake of the drawing library.
import { expect, test, vi } from "vitest";
import type { Places } from "./layout/place.ts";
import {
  beside,
  endAt,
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
  zoomOf as seenZoom,
  type Ends,
  type Shape,
} from "../../test/view-stage.ts";
import { withRoom, zoomOf } from "./room.js";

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
  expect(seenZoom(staged(data, places))).toBeCloseTo(
    SCREEN.height - 2 * PADDING,
    6,
  );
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
  "nodes that get closer for the labels beside them are drawn smaller (units of %i)",
  (scale) => {
    const shape = drawnAt(SHAPED["with just room for its nodes"], scale);
    const { data, places } = shape;
    const seen = staged(data, places, 10, { ends: beside(shape, () => 130) });
    const share = (seenZoom(seen) * scale) / 50;
    expect(share).toBeLessThan(0.99);
    expect(seen.it.share()).toBeCloseTo(share, 6);
  },
);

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
const wideWith = (ends: Ends) => staged(WIDE.data, WIDE.places, 10, { ends });
test("a label that shows from the zoom of the whole graph on has room", () => {
  const all = beside(WIDE, ordinary);
  const seen = wideWith((whole) =>
    all(whole).map((end) => ({ ...end, from: whole })),
  );
  const whole = seenZoom(wideWith(() => []));
  const end = lastEnd(seen, WIDE, all, whole);
  expect(end).toBeLessThanOrEqual(SCREEN.width - 2);
  expect(end).toBeGreaterThan(SCREEN.width - 40);
});

test("the labels, of which each choice takes long, are asked for a few times to find their room", () => {
  let asked = 0;
  const all = beside(WIDE, ordinary);
  wideWith((whole) => {
    asked += 1;
    return all(whole);
  });
  expect(asked).toBeGreaterThan(0);
  expect(asked).toBeLessThanOrEqual(4);
});

test("a label that is longer than a narrow view has room for is given as much as any may have, which halves the graph at most", () => {
  const screen = { width: 240, height: 300 };
  const shape = ranks(20, 100);
  const { data, places } = shape;
  const before = seenZoom(staged(data, places, 4, { screen }));
  const ends = beside(shape, () => 2000);
  const zoom = seenZoom(staged(data, places, 4, { screen, ends }));
  expect(zoom).toBeGreaterThanOrEqual(before / 2);
  expect(zoom).toBeLessThan(0.75 * before);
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
    // The node is 30 px from the left, and 8 px stay free at the right
    const zoomWith = (long: number) => {
      const ends = () => [endAt({ x: 0, y: high / 2 }, long)];
      return zoomOf(withRoom(box, view, ends), view);
    };
    expect(zoomWith(202)).toBeCloseTo(zoomOf(box, view), 6);
    expect(zoomWith(220)).toBeLessThan(0.99 * zoomOf(box, view));
  },
);

test("names above the highest node and below the lowest are in view too", () => {
  const view = { width: 800, height: 600 };
  const box: Parameters<typeof withRoom>[0] = { x: [0, 100], y: [0, 1000] };
  const name = { x: 50, left: 0, right: 0, from: 0 };
  const ends = () => [
    { ...name, y: 0, down: 100, up: 0 },
    { ...name, y: 1000, down: 0, up: 100 },
  ];
  const roomy = withRoom(box, view, ends);
  const zoom = zoomOf(roomy, view);
  const middle = (roomy.y[0] + roomy.y[1]) / 2;
  const fromMiddle = (y: number) => Math.abs(y - middle) * zoom;
  for (const y of [0, 1000])
    expect(fromMiddle(y) + 100).toBeLessThanOrEqual(view.height / 2);
});

test.each([
  ["as narrow as what stays free beside a graph", 60, 600],
  ["lower than that", 800, 40],
])(
  "in a view that is %s no name is asked for, which takes long, and the graph is as it was",
  (_, width, height) => {
    const box: Parameters<typeof withRoom>[0] = { x: [0, 100], y: [0, 100] };
    const ends = vi.fn(() => []);
    expect(withRoom(box, { width, height }, ends)).toBe(box);
    expect(ends).not.toHaveBeenCalled();
  },
);

test("a row of boxes that fills the width of the view is seen at 1:1, however the gaps between them add up", () => {
  const view = { width: 1000, height: 400 };
  const across = view.width - 2 * PADDING;
  const off: string[] = [];
  for (let count = 2; count <= 20; count += 1)
    for (let width = 1; count * width < across; width += 3) {
      const gap = (across - count * width) / (count - 1);
      let [from, to, left] = [Infinity, -Infinity, -across / 2];
      // As a layout puts one box after the other, and as far as they reach
      for (let i = 0; i < count; i += 1) {
        const x = left + width / 2;
        from = Math.min(from, x - width / 2);
        to = Math.max(to, x + width / 2);
        left += width + gap;
      }
      const room = withRoom(
        { x: [from, to], y: [-20, 20] },
        view,
        () => [],
        1,
        true,
      );
      if (Math.abs(zoomOf(room, view) - 1) > 1e-6)
        off.push(`${count} of ${width}`);
    }
  expect(off).toEqual([]);
});
