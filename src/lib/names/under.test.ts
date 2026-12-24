// What lies under the names of a graph. The answers for many made-up graphs, found in cells and left off early, are those
// of looking at every line and every disc.
import { expect, test } from "vitest";
import { random } from "../../../test/graphs.ts";
import { GAP, spotAt, type Side, type Spot } from "./spots.ts";
import { boundsIn, lastOver, lastThrough, leavesThrough } from "./through.ts";
import { Under, type Look, type Mark, type Way } from "./under.ts";

const GROWN = { from: 0, to: Infinity, at: 1, by: 0 };
const BESIDE = 6;

const spot = (x0: number, y0: number, w: number, h = 16): Spot => ({
  ...{ x0, y0, x1: Math.sign(x0) * 10, y1: Math.sign(y0) * 10, w, h },
  ...{ side: "right", lines: ["name"] },
});

const SIDES: Side[] = [
  ...["right", "left", "below", "above", "right down", "right up"],
  ...["left down", "left up", "above right", "above left"],
  ...["below right", "below left"],
] as Side[];

function drawing(seed: number) {
  const next = random(seed);
  const upTo = (most: number) => Math.floor(next() * (most + 1));
  const pick = <T>(...all: T[]): T => all[upTo(all.length - 1)];
  // Some share their place, and all are of one size in half of the graphs
  const size = seed % 2 === 0 ? () => 8 : () => 4 + upTo(20);
  const wide = pick(3, 12, 40);
  const nodes = Array.from({ length: 2 + upTo(40) }, () => ({
    ...{ x: upTo(wide) * 25, y: upTo(wide) * 25 },
    size: size(),
  }));
  const node = () => upTo(nodes.length - 1);
  const ways: Way[] = Array.from({ length: upTo(30) }, () => {
    // A loop is no way but a mark
    const from = node();
    const to = (from + 1 + upTo(nodes.length - 2)) % nodes.length;
    const bends = Array.from({ length: pick(0, 0, 1, 2) }, () => [
      upTo(wide) * 25,
      upTo(wide) * 25,
    ]);
    const ends = [from, to].map((i) => [nodes[i].x, nodes[i].y]);
    return { points: [ends[0], ...bends, ends[1]].flat(), from, to };
  });
  const marks: Mark[] = Array.from({ length: upTo(12) }, () => {
    const at = node();
    const { x, y } = nodes[at];
    const [ox, oy] = [upTo(40) - 20, upTo(40) - 20];
    return { at, x, y, ox, oy, r: pick(0, 3, 6), free: pick(0, 4) };
  });
  // Boxes anywhere, or a name where one stands: at each side of its node, of one or two lines
  const place = () =>
    seed % 3 === 0
      ? spot(pick(-60, -30, 0, 30, 60), pick(-25, 0, 25), pick(20, 60, 140))
      : spotAt(
          pick(...SIDES),
          { lines: ["name"], w: pick(20, 60, 140), h: pick(16, 38) },
          pick(4, 8, 20),
        );
  const spots = Array.from({ length: 1 + upTo(3) }, place);
  const under = new Under(nodes, ways, marks, [GROWN], BESIDE);
  return { nodes, ways, marks, spots, under, node, pick };
}

type Drawing = ReturnType<typeof drawing>;

// The closest zoom at which a node or a head is under a place, by looking at each
function discUnder(
  { nodes, marks }: Drawing,
  at: number,
  box: Spot,
  { heads, near, beyond }: Look,
  /** Of its radius and the room around it */
  part = 1,
) {
  const own = nodes.map(({ x, y, size }) => ({
    ...{ x, y, ox: 0, oy: 0 },
    ...{ r: size + (heads && !near ? beyond : 0), free: GAP },
  }));
  const all = [...own, ...(heads ? marks : [])];
  const seen = near ? { ...box, w: box.w + 2 * BESIDE } : box;
  return all.reduce((most, disc, i) => {
    if (i === at) return most;
    const free = heads && !near ? disc.free : 0;
    const zoom = lastOver(
      { ...disc, r: part * disc.r, free: part * free },
      nodes[at].x,
      nodes[at].y,
      seen,
      GROWN,
    );
    return Math.max(most, zoom);
  }, 0);
}

// A piece as it is seen from a node: from the end that is at the node, if one is
function seenFrom(
  { nodes }: Drawing,
  at: number,
  points: readonly number[],
  isBack: boolean,
) {
  const ordered = isBack ? [...points.slice(2), ...points.slice(0, 2)] : points;
  const { x, y } = nodes[at];
  const [px, py, qx, qy] = ordered;
  return { px: px - x, py: py - y, qx: qx - x, qy: qy - y };
}

function piecesOf(all: Drawing, at: number, { points, to }: Way) {
  return Array.from({ length: points.length / 2 - 1 }, (_, i) =>
    points.slice(2 * i, 2 * i + 4),
  )
    .filter(([px, py, qx, qy]) => px !== qx || py !== qy)
    .map((four) => seenFrom(all, at, four, to === at));
}

function linesBy(
  all: Drawing,
  at: number,
  box: Spot,
  zoom: number,
  others: boolean,
) {
  return all.ways.filter(
    (way) =>
      !(others && (way.from === at || way.to === at)) &&
      piecesOf(all, at, way).some((piece) =>
        piece.px === 0 && piece.py === 0
          ? leavesThrough(piece.qx, piece.qy, box, 1)
          : lastThrough(piece, boundsIn(box, GROWN)) > zoom,
      ),
  ).length;
}

const SEEDS = Array.from({ length: 2000 }, (_, i) => i + 1);

const failures = (check: (seed: number) => unknown) =>
  SEEDS.filter((seed) => check(seed) !== undefined).slice(0, 5);

test("a place is told to be taken at a zoom beyond the floor just where a node or a head is under it there", () => {
  const check = (seed: number) => {
    const all = drawing(seed);
    const at = all.node();
    const floor = all.pick(0.05, 0.4, 1, 3, 8);
    const look: Look = {
      ...{ heads: all.pick(true, false), near: all.pick(true, false, false) },
      ...{ beyond: all.pick(0, 0, 12, 40), most: 0 },
    };
    const said = all.under.until(at, all.spots, floor, look);
    // A disc is taken for a square here: the round one in it is surely under, its corners need not be
    const wrong = all.spots.filter((box, i) => {
      const most = discUnder(all, at, box, look);
      const surely = discUnder(all, at, box, look, Math.SQRT1_2);
      if (said[i] === floor) return surely > floor;
      return !(said[i] > floor && said[i] <= most);
    });
    return wrong.length > 0 ? said : undefined;
  };
  expect(failures(check)).toEqual([]);
});

test("the lines under a place are counted once each, up to as many as are asked for", () => {
  const check = (seed: number) => {
    const all = drawing(seed);
    const at = all.node();
    const zoom = all.pick(0.05, 0.4, 1, 3, 8);
    const most = all.pick(1, 2, 3, 100);
    const others = all.pick(true, false);
    const wrong = all.spots.filter(
      (box) =>
        all.under.linesUnder(at, box, zoom, most, others) !==
        Math.min(most, linesBy(all, at, box, zoom, others)),
    );
    return wrong.length > 0 ? wrong : undefined;
  };
  expect(failures(check)).toEqual([]);
});

test("a place is stuck just where a line of its node leaves through it, or a head stays under it", () => {
  const check = (seed: number) => {
    const all = drawing(seed);
    const at = all.node();
    const { x, y } = all.nodes[at];
    const wrong = all.spots.filter((box) => {
      const head = all.marks.some(
        (mark) =>
          mark.at === at && lastOver(mark, x, y, box, GROWN) === Infinity,
      );
      const line = all.ways
        .filter(({ from, to }) => from === at || to === at)
        .some((way) =>
          piecesOf(all, at, way).some(
            ({ px, py, qx, qy }) =>
              px === 0 && py === 0 && leavesThrough(qx, qy, box, 1),
          ),
        );
      return all.under.isStuck(at, box) !== (head || line);
    });
    return wrong.length > 0 ? wrong : undefined;
  };
  expect(failures(check)).toEqual([]);
});

// A name from 40 to 80 pixels right of its node
const RIGHT: Spot = { ...spot(60, 0, 40), x1: 0 };
const node = (x: number, y = 0) => ({ x, y, size: 8 });

test("a node that only the end of a name reaches is found", () => {
  const under = new Under([node(0), node(91)], [], [], [GROWN]);
  const look = { heads: true, beyond: 0, most: 0 };
  const [said] = under.until(0, [RIGHT], 1, look);
  expect(said).toBeGreaterThan(1);
});

test("the lines of the node itself are counted, unless they are to be left out", () => {
  const way = { points: [0, 0, 100, 0], from: 0, to: 1 };
  const under = new Under([node(0), node(100)], [way], [], [GROWN]);
  expect(under.linesUnder(0, RIGHT, 1, 9)).toBe(1);
  expect(under.linesUnder(0, RIGHT, 1, 9, true)).toBe(0);
});

test("of two nodes on one spot, a line of the other one is under the name, whichever way it points", () => {
  const nodes = [node(0), node(0), node(100)];
  const count = (points: number[], from: number, to: number) =>
    new Under(nodes, [{ points, from, to }], [], [GROWN]).linesUnder(
      ...([0, RIGHT, 5, 9] as const),
    );
  expect(count([0, 0, 100, 0], 1, 2)).toBe(1);
  expect(count([100, 0, 0, 0], 2, 1)).toBe(1);
});

// The floor may be just where one thing leaves the name: what stays under it closer up counts no less
test("a thing that leaves a place just at the floor does not hide one that stays closer up", () => {
  const nodes = [node(0), node(50), { x: 52, y: 0, size: 30 }];
  const first = { x: 50, y: 0, ox: 0, oy: 0, r: 8, free: GAP };
  const floor = lastOver(first, 0, 0, RIGHT, GROWN);
  const under = new Under(nodes, [], [], [GROWN]);
  const look = { heads: true, beyond: 0, most: 0 };
  expect(under.until(0, [RIGHT], floor, look)[0]).toBeGreaterThan(floor);
});
