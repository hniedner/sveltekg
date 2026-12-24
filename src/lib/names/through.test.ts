// From which zoom on nothing lies under a name any more. Many made-up cases, each held against the plain geometry: at a
// zoom a place of the graph is so many times as far from the node, and a name keeps its size on the screen.
import { expect, test } from "vitest";
import { random } from "../../../test/graphs.ts";
import type { Phase } from "./swell.ts";
import {
  areApart,
  boundsIn,
  isBeside,
  lastMeeting,
  lastOver,
  lastThrough,
  leavesThrough,
  reachOf,
  type Box,
  type Disc,
  type Placed,
} from "./through.ts";

// The box of a name, with so much more or less around it
interface Around {
  readonly wide: number;
  readonly tall: number;
}
// What is surely of the letters, and what is surely clear of them: between the two the package may answer either way
const INNER: Around = { wide: 0, tall: -2 };
const OUTER: Around = { wide: 3.5, tall: 0 };

const centre = ({ x0, y0, x1, y1 }: Box, share: number) => ({
  x: x0 + share * x1,
  y: y0 + share * y1,
});

// Whether a straight way from p to q, in pixels from the node, has a point inside the box
function crosses(
  [px, py, qx, qy]: readonly number[],
  { x, y }: { x: number; y: number },
  wide: number,
  tall: number,
): boolean {
  let [from, to] = [0, 1];
  for (const [at, by, least, most] of [
    [px, qx - px, x - wide, x + wide],
    [py, qy - py, y - tall, y + tall],
  ]) {
    if (by === 0) {
      if (at <= least || at >= most) return false;
      continue;
    }
    const [a, b] = [(least - at) / by, (most - at) / by];
    [from, to] = [Math.max(from, Math.min(a, b)), Math.min(to, Math.max(a, b))];
  }
  return from < to;
}

// From far out to very close
const ZOOMS = Array.from({ length: 121 }, (_, i) => 10 ** (i / 20 - 3));

/** What is wrong with the answer that `zoom` is the closest one at which something is under a name */
function wrong(
  zoom: number,
  isUnder: (at: number, around: Around) => boolean,
): string | undefined {
  const later = [zoom * 1.001, zoom * 1.1, ...ZOOMS]
    .filter((at) => at > zoom * 1.0005 && at < 1e4)
    .find((at) => isUnder(at, INNER));
  if (later !== undefined) return `said ${zoom}, but under at ${later}`;
  if (zoom === Infinity)
    return isUnder(1e5, OUTER) ? undefined : "said for ever, but free close up";
  return zoom === 0 || isUnder(zoom * 0.9999, OUTER)
    ? undefined
    : `said ${zoom}, but free just before`;
}

// Round numbers among them: lines are often level, upright, through a node or along the side of a name
function drawing(seed: number) {
  const next = random(seed);
  const pick = <T>(...all: T[]): T => all[Math.floor(next() * all.length)];
  const whole = (most: number) => Math.round((next() * 2 - 1) * most);
  const coordinate = () =>
    pick(0, whole(3) * 20, whole(100), next() * 400 - 200);
  const offset = () => pick(0, whole(60));
  const box = (): Box => ({
    ...{ x0: offset(), y0: offset(), x1: offset(), y1: offset() },
    ...{ w: 10 + whole(5) * 2 + pick(0, 40, 90), h: pick(14, 17, 34) },
  });
  const share = pick(0, 0.3, 1);
  const phase: Phase = pick(
    { from: 0, to: Infinity, at: share, by: 0 },
    { from: 0, to: Infinity, at: 0, by: next() },
  );
  return { next, pick, whole, coordinate, box, phase };
}

const shareAt = ({ at, by }: Phase, zoom: number) => at + by * zoom;

const CASES = Array.from({ length: 1500 }, (_, i) => i + 1);

const failures = (check: (seed: number) => string | undefined) =>
  CASES.flatMap((seed) => {
    const said = check(seed);
    return said === undefined ? [] : [`case ${seed}: ${said}`];
  }).slice(0, 5);

test("a line is through a name up to the zoom that is answered, and never closer", () => {
  const check = (seed: number) => {
    const { pick, coordinate, box, phase } = drawing(seed);
    const name = box();
    const [px, py] = [coordinate(), coordinate()];
    // Also pieces that run exactly through the node
    const times = pick(undefined, undefined, -1, -0.5, 2);
    const [qx, qy] =
      times === undefined
        ? [coordinate(), coordinate()]
        : [px * times, py * times];
    // One that ends at the node is that node's own, which leaves through its name or not (below)
    const isOwn = (px === 0 && py === 0) || (qx === 0 && qy === 0);
    if (isOwn || (px === qx && py === qy)) return undefined;
    const zoom = lastThrough({ px, py, qx, qy }, boundsIn(name, phase));
    return wrong(zoom, (at, { wide, tall }) =>
      crosses(
        [at * px, at * py, at * qx, at * qy],
        centre(name, shareAt(phase, at)),
        name.w / 2 + wide,
        name.h / 2 + tall,
      ),
    );
  };
  expect(failures(check)).toEqual([]);
});

test("a disc is under a name up to the zoom that is answered, and never closer", () => {
  const check = (seed: number) => {
    const { pick, whole, coordinate, box, phase } = drawing(seed);
    const name = box();
    const node = { x: pick(0, whole(50)), y: pick(0, whole(50)) };
    const disc: Disc = {
      ...{ x: node.x + coordinate(), y: node.y + coordinate() },
      ...{ ox: pick(0, whole(30)), oy: pick(0, whole(30)) },
      ...{ r: pick(0, 5, 10), free: pick(0, 4, 8) },
    };
    const zoom = lastOver(disc, node.x, node.y, name, phase);
    return wrong(zoom, (at, { wide, tall }) => {
      const share = shareAt(phase, at);
      const { x, y } = centre(name, share);
      const reach = disc.free + share * disc.r;
      const dx = at * (disc.x - node.x) + share * disc.ox - x;
      const dy = at * (disc.y - node.y) + share * disc.oy - y;
      return (
        Math.abs(dx) < name.w / 2 + wide + reach - 1e-4 &&
        Math.abs(dy) < name.h / 2 + tall + reach - 1e-4
      );
    });
  };
  expect(failures(check)).toEqual([]);
});

test("two names meet up to the zoom that is answered, and never closer", () => {
  const check = (seed: number) => {
    const { coordinate, box, phase } = drawing(seed);
    const placed = (): Placed => ({
      ...box(),
      ...{ x: coordinate(), y: coordinate() },
    });
    const [a, b] = [placed(), placed()];
    const zoom = lastMeeting(a, b, phase);
    return wrong(zoom, (at, around) => {
      const share = shareAt(phase, at);
      const [one, other] = [centre(a, share), centre(b, share)];
      const dx = at * (a.x - b.x) + one.x - other.x;
      const dy = at * (a.y - b.y) + one.y - other.y;
      // Names keep some room between them: at most this much
      const room = around === OUTER ? { x: 10, y: 2 } : { x: 0, y: 0 };
      return (
        Math.abs(dx) < (a.w + b.w) / 2 + room.x &&
        Math.abs(dy) < (a.h + b.h) / 2 + room.y
      );
    });
  };
  expect(failures(check)).toEqual([]);
});

test("what is quickly told to be beside a name is under it at no zoom from there on", () => {
  let told = 0;
  const check = (seed: number) => {
    const { pick, whole, coordinate, box } = drawing(seed);
    const placed = () => ({ ...box(), x: coordinate(), y: coordinate() });
    const [name, other] = [placed(), placed()];
    const { x, y } = other;
    const [ox, oy] = [pick(0, whole(30)), pick(0, whole(30))];
    const disc = { x, y, ox, oy, r: pick(0, 5, 10), free: pick(0, 4, 8) };
    const zoom = pick(0.02, 0.3, 1, 3);
    const isBy = isBeside(disc, name.x, name.y, name, zoom);
    const isFar = areApart(name, other, zoom);
    told += Number(isBy) + Number(isFar);
    const isNear = (at: number, isDisc: boolean) => {
      // Nodes grow until they have their size at a zoom of 1
      const share = Math.min(1, at);
      const [mine, its] = [centre(name, share), centre(other, share)];
      const off = isDisc ? { x: share * ox, y: share * oy } : its;
      const reach = disc.free + share * disc.r;
      const [wide, tall] = isDisc
        ? [name.w / 2 + reach, name.h / 2 - 1 + reach]
        : [(name.w + other.w) / 2, (name.h + other.h) / 2];
      return (
        Math.abs(at * (x - name.x) + off.x - mine.x) < wide - 1e-4 &&
        Math.abs(at * (y - name.y) + off.y - mine.y) < tall - 1e-4
      );
    };
    const later = [zoom, ...ZOOMS].filter((at) => at >= zoom);
    if (isBy && later.some((at) => isNear(at, true))) return "a disc";
    if (isFar && later.some((at) => isNear(at, false))) return "a name";
    return undefined;
  };
  expect(failures(check)).toEqual([]);
  expect(told).toBeGreaterThan(CASES.length / 2);
});

// Beside its node, 40 to 100 pixels from it, and 16 high
const BESIDE: Box = { x0: 40, y0: 0, x1: 30, y1: 0, w: 60, h: 16 };

test.each([
  ["to the name's side", 1, 0, true],
  ["away from it", -1, 0, false],
  ["straight up from the node", 0, 1, false],
  ["a little up, still through the name", 20, 1, true],
  ["steeply up", 2, 1, false],
  ["to a node on the same place", 0, 0, false],
])("a line that leaves the node %s", (_, x, y, isThrough) => {
  expect(leavesThrough(x, y, BESIDE, 1)).toBe(isThrough);
});

test.each<[string, Box]>([
  ["right and up", { x0: 30, y0: 10, x1: 8, y1: 4, w: 60, h: 16 }],
  ["left and down", { x0: -30, y0: -10, x1: -8, y1: -4, w: 60, h: 16 }],
])(
  "no corner of a name %s of its node is further from it than its reach",
  (_, box) => {
    const { x, y } = centre(box, 1);
    const corner = Math.hypot(Math.abs(x) + box.w / 2, Math.abs(y) + box.h / 2);
    expect(reachOf(box)).toBeGreaterThanOrEqual(corner);
    expect(reachOf(box)).toBeLessThan(corner + 4);
  },
);

// As of a node that shares its place with another one
test("a line that ends at the node and leads away from its name is at no zoom through it", () => {
  const phase = { from: 0, to: Infinity, at: 1, by: 0 };
  const piece = { px: 0, py: 0, qx: -100, qy: 0 };
  expect(lastThrough(piece, boundsIn(BESIDE, phase))).toBe(0);
});
