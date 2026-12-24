// Made-up crowds of names round their nodes, with lines among them, and what shows of them as the view comes closer.
import { expect } from "vitest";
import { shorten } from "../src/lib/label-text.ts";
import type { NameRoom } from "../src/lib/layout/drawn.ts";
import type { Name, Standing } from "../src/lib/names/named.ts";
import { finished } from "../src/lib/names/parts.ts";
import { Placing } from "../src/lib/names/place.ts";
import { offOf } from "../src/lib/names/spots.ts";
import { phasesOf } from "../src/lib/names/swell.ts";
import type { Frame } from "../src/lib/names/choice.ts";
import type { Mark, Way } from "../src/lib/names/under.ts";
import { random } from "./graphs.ts";

const width = (of: string) => 6 * of.length;
const cut = (of: string, most: number) => shorten(of, width, most);
export const TEXT = { width, height: 16, cut, most: 200 };
const NODE = { size: 3, heads: 0, marked: false, leads: false, rank: 0 };

export const name = (
  label: string,
  x: number,
  y: number,
  more: Partial<Name> = {},
) => ({ label, x, y, ...NODE, ...more }) satisfies Name;

const WORDS = [
  ...["amber", "kettle", "of", "northern", "lantern", "drum", "with", "a"],
  "handle",
];

/** Names of one to nine words, many alike, some with room of their layout, some to be there in any case */
export function crowdOf(seed: number) {
  const next = random(seed);
  const upTo = (most: number) => Math.floor(next() * (most + 1));
  const side = () => (["right", "left", "above", "below"] as const)[upTo(3)];
  const [count, high] = [3 + upTo(30), 40 + upTo(260)];
  const label = () =>
    Array.from({ length: 1 + upTo(upTo(8)) }, () => WORDS[upTo(8)]).join(" ");
  const shared = label();
  const names = Array.from({ length: count }, (_, i) => {
    const only = next() < 0.3;
    const room = {
      ...{ side: only ? ("right" as const) : side(), only },
      ...{ lines: (1 + upTo(1)) as NameRoom["lines"], width: 30 + upTo(120) },
    };
    const own = next() < 0.3 ? `${shared} ${WORDS[upTo(3)]}` : label();
    return name(own, upTo(2 * high) - high, upTo(high) - high / 2, {
      ...{ rank: upTo(3), marked: next() < 0.15, leads: next() < 0.2 },
      ...(next() < 0.5 ? { room } : {}),
      size: 3 + upTo(5),
      heads: i % 4 === 0 ? 8 : 0,
    });
  });
  const ways: Way[] = Array.from({ length: upTo(2 * count) }, () => {
    const [from, to] = [upTo(count - 1), upTo(count - 1)];
    const points = [names[from], names[to]].flatMap(({ x, y }) => [x, y]);
    return { points, from, to };
  });
  const whole = [0.5, 1, 4][upTo(2)];
  return { names, ways, whole, isPills: next() < 0.3 };
}

export interface Crowded {
  readonly names: readonly Name[];
  readonly ways: readonly Way[];
  readonly whole: number;
  readonly isPills?: boolean;
  readonly shows?: Frame["shows"];
  readonly marks?: readonly Mark[];
  /** Nodes keep their size at every zoom */
  readonly isGrown?: boolean;
  /** Room is still to be made for the names */
  readonly isOpen?: boolean;
}

/** Answers for a zoom, so many times as close as whole, with all that shows there. Zooms are asked for going closer */
export function placedIn(
  { names, ways, whole, isPills, isOpen, ...more }: Crowded,
  text = TEXT,
) {
  const { shows = () => true, isGrown, marks = [] } = more;
  const share = (ratio: number) => (isGrown ? 1 : Math.min(1, 0.5 / ratio));
  const phases = phasesOf(share, whole, 10);
  const placing = new Placing(
    { names, ways, marks },
    { far: whole / 4, whole, phases },
    text,
    { shows, ...(isPills && { isPills }), ...(isOpen && { isOpen }) },
  );
  const all = new Map<number, Standing>();
  return (closer: number) => {
    const zoom = closer * whole;
    finished(placing.to(zoom)).forEach((spot, i) => all.set(i, spot));
    return new Map([...all].filter(([, { from }]) => from <= zoom * 1.000001));
  };
}

// The box of each name that shows at a zoom, on the screen with y upwards
function boxesOf(
  { names, whole }: Crowded,
  shown: ReadonlyMap<number, Standing>,
  closer: number,
) {
  const zoom = closer * whole;
  const share = Math.min(1, 0.5 * closer);
  return [...shown].map(([i, spot]) => {
    const { dx, dy } = offOf(spot, share);
    const [x, y] = [names[i].x * zoom + dx, names[i].y * zoom + dy];
    return { i, x, y, w: spot.w, h: spot.h, lines: spot.lines.length };
  });
}

/** The pairs of names that lie on each other at a zoom, a pixel's touch apart */
export function onEachOther(
  crowd: Crowded,
  shown: ReadonlyMap<number, Standing>,
  closer: number,
): string[] {
  // A line of a name is higher than its letters
  const boxes = boxesOf(crowd, shown, closer).map((box) => ({
    ...box,
    h: box.h - 3 * box.lines,
  }));
  return boxes.flatMap((a, at) =>
    boxes
      .slice(at + 1)
      .filter(
        (b) =>
          Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.5 &&
          Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.5,
      )
      .map((b) => `${a.i} on ${b.i} at ${closer}`),
  );
}

export const ZOOMS = [1, 1.1, 1.3, 2.5, 5, 9, 20, 40, 100] as const;

/** Each crowd at every zoom */
export function seenOf(seed: number) {
  const crowd = crowdOf(seed);
  const at = placedIn(crowd);
  const seen = ZOOMS.map((closer) => [closer, at(closer)] as const);
  expect(seen.length).toBe(ZOOMS.length);
  return { crowd, seen };
}

// Whether a straight line comes into a box
function enters(
  [px, py, qx, qy]: readonly number[],
  { x, y, w, h }: { x: number; y: number; w: number; h: number },
): boolean {
  return Array.from({ length: 401 }, (_, i) => i / 400).some(
    (t) =>
      Math.abs(px + t * (qx - px) - x) < w / 2 &&
      Math.abs(py + t * (qy - py) - y) < h / 2,
  );
}

/**
 * The names that do not show at a zoom though one line right of their node is free of every name, node, line and head of
 * an arrow by a few pixels
 */
export function withoutNeed(
  crowd: Crowded,
  shown: ReadonlyMap<number, Standing>,
  closer: number,
): string[] {
  const { names, ways, whole } = crowd;
  const zoom = closer * whole;
  const boxes = boxesOf(crowd, shown, closer);
  const lines = ways.map(({ points }) => points.map((at) => at * zoom));
  return names.flatMap((own, i) => {
    if (shown.has(i) || own.room) return [];
    const w = width(own.label);
    if (w > TEXT.most) return [];
    const box = {
      ...{ x: own.x * zoom + own.size + 4 + w / 2, y: own.y * zoom },
      ...{ w: w + 12, h: 28 },
    };
    const onName = boxes.some(
      (b) =>
        Math.abs(b.x - box.x) < (b.w + box.w) / 2 &&
        Math.abs(b.y - box.y) < (b.h + box.h) / 2,
    );
    const onNode = names.some((other, j) => {
      const reach = other.size + other.heads + 12;
      return (
        j !== i &&
        Math.abs(other.x * zoom - box.x) < box.w / 2 + reach &&
        Math.abs(other.y * zoom - box.y) < box.h / 2 + reach
      );
    });
    const free = !onName && !onNode && !lines.some((way) => enters(way, box));
    return free ? [`${i} at ${closer}`] : [];
  });
}

/** A straight line that ends at none of the nodes of a test */
export const wall = (...points: number[]): Way => ({ points, from: 0, to: 0 });
