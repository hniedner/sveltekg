// Which names a drawing shows at which zoom, as they are chosen for its graph and its view.
import type { DrawnGraph } from "../graph.ts";
import type { Naming } from "../layout/naming.ts";
import type { Place } from "../layout/place.ts";
import { FURTHEST } from "../legible.js";
import type { End } from "../room.ts";
import { readGraph, type Kept } from "./graph.js";
import { shortBefore } from "./named.js";
import type { Graph, Name } from "./named.ts";
import type { Work } from "./parts.ts";
import { Placing } from "./place.js";
import { offOf, type Spot, type Text } from "./spots.js";
import { phasesOf, shareIn } from "./swell.js";

// Between a name and the edge of the view or what lies over it
const FREE = 3;
// Between a name and the edge of the view: less than the room beside a graph leaves there
const EDGE = 6;

export interface Sides {
  readonly width: number;
  readonly height: number;
}

/** A box on the screen, from the top left of the view */
export interface Cover extends Place, Sides {}

export interface Movement {
  readonly arrived: boolean;
  /** To places nobody knows yet, unlike in a glide */
  readonly settling?: boolean;
  /** The graph has been laid out anew: names stand where they are best, whatever was before */
  readonly anew?: boolean;
  /** How far apart the layout lets nodes be taken to stand; `null`: as they do */
  readonly apart?: number | null;
  /** One unit of the places is a pixel, as in the package's own layouts, and not only in the application's own terms */
  readonly inPixels?: boolean;
  /** What the layout tells of the names; as before without it */
  readonly naming?: Naming;
}

export interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): Sides;
  getCamera(): { readonly ratio: number };
}

export interface Parts {
  readonly sigma: Seen;
  /** The share of their size that nodes are drawn at, now or at another ratio of the camera */
  readonly share: (ratio?: number) => number;
  /** The share of their size that letters have where the whole graph is seen */
  readonly letters: () => number;
  /** The middle of the view that shows the whole graph, in the graph */
  readonly middle: () => Place | undefined;
  /** Whether names stand on pills */
  readonly isPills?: () => boolean;
  /** What lies over the view, as its buttons do */
  readonly covers: () => readonly Cover[];
}

export interface Choice {
  /** All that the names were chosen by; empty where they are not to be seen */
  readonly by: readonly unknown[];
  readonly placed: ReadonlyMap<string, Kept>;
  /** Adds those that show at a zoom that names are placed for: they are looked for only then */
  readonly find: (zoom: number) => Work;
  /** Where a name has free ground at such a zoom, all of it, whatever other names there are */
  readonly freeFor: (key: string, zoom: number) => readonly Spot[];
  /** The zoom at which the graph was whole then */
  readonly whole: number;
  /** Of their size, what nodes were drawn at where the graph was whole, and what letters were */
  readonly share: number;
  readonly letters: number;
}

export const NOTHING: Choice = {
  by: [],
  placed: new Map(),
  *find() {},
  freeFor: () => [],
  ...{ whole: 0, share: 1, letters: 1 },
};

/** Where a name is seen from its node at a zoom, in pixels with y upwards */
interface Seated {
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
}

/** The view that shows the whole graph */
export interface Frame {
  /** Whether a name is seen in it at a zoom, all of it */
  readonly shows: (node: Place, name: Seated, zoom: number) => boolean;
  /** Room is still to be made for the names: they stand only where the layout has left it, or the graph gets smaller */
  readonly isOpen?: boolean;
  /** Names stand on pills, which may cover lines where nothing is free */
  readonly isPills?: boolean;
  /** Names that are not looked for */
  readonly isLeftOut?: (name: Name) => boolean;
  /** What it was made of: the same shows the same */
  readonly of?: readonly unknown[];
}

// The box of a name on the screen, from the middle of the view
const boxOf = (
  node: Place,
  { dx, dy, w, h }: Seated,
  middle: Place,
  zoom: number,
) => ({
  left: (node.x - middle.x) * zoom + dx - w / 2,
  top: (middle.y - node.y) * zoom - dy - h / 2,
  w,
  h,
});

/** Tells what of the names is seen where the whole graph is in view */
export function frameOf(
  { width, height }: Sides,
  middle: Place,
  covers: readonly Cover[],
): Frame {
  const isUnder =
    ({ left, top, w, h }: ReturnType<typeof boxOf>) =>
    (cover: Cover) =>
      left < cover.x + cover.width + FREE &&
      left + w > cover.x - FREE &&
      top < cover.y + cover.height + FREE &&
      top + h > cover.y - FREE;
  return {
    of: [width, height, middle, covers],
    shows(node, spot, zoom) {
      const box = boxOf(node, spot, middle, zoom);
      const isIn =
        Math.abs(box.left + box.w / 2) + box.w / 2 <= width / 2 - EDGE &&
        Math.abs(box.top + box.h / 2) + box.h / 2 <= height / 2 - EDGE;
      const at = {
        ...box,
        left: box.left + width / 2,
        top: box.top + height / 2,
      };
      return isIn && !covers.some(isUnder(at));
    },
  };
}

// So many nodes are not drawn smaller for names that their layout has left no room for
const MANY = 150;
const isCrowd = ({ order, rooms }: Naming) =>
  order.length > MANY && !rooms?.size;

const isColumn = ({ rooms }: Naming) =>
  [...(rooms?.values() ?? [])].some(({ only }) => only);
// Whether there is no name to make room for
export const isNone = (naming: Naming, isAgain: boolean) =>
  isAgain ? !isColumn(naming) : isCrowd(naming);

// Before the view has room for the names
export const ANY: Frame = { shows: () => true, isOpen: true };
export const SURE: Frame = { ...ANY, isLeftOut: ({ marked }) => !marked };

// All that names are chosen by, as a text. Without the last digits, which may be others where a zoom or a place is told
// again, and without the places that names had before
const written = (by: readonly unknown[]): string =>
  JSON.stringify(by, (key, value: unknown) => {
    if (key === "kept") return undefined;
    return typeof value === "number" ? value.toPrecision(9) : value;
  });

// Another font has another width for some
const textBy = ({ names }: Graph, { width, height, most }: Text) => [
  ...[height, most],
  ...names.map(({ label }) => width(label)),
];

function* isSame(
  now: readonly unknown[],
  before: readonly unknown[],
): Work<boolean> {
  if (now.length === 0 || before.length === 0) return false;
  const text = written(now);
  yield;
  return text === written(before);
}

// Finds the names of a zoom once those are found that were looked for before. That may have been left in the middle: what
// it had found by then would be lost to the names that show
function inTurn(find: (zoom: number) => Work): (zoom: number) => Work {
  let left: Work | undefined;
  return function* (zoom) {
    if (left) yield* left;
    left = find(zoom);
    yield* left;
    left = undefined;
  };
}

// Where letters are smaller all is as it would be with letters of full size that much closer: names are placed for that
export function* choose(
  { sigma, share, letters: lettersOf }: Parts,
  text: Text,
  naming: Naming,
  seenAt: number,
  frame: Frame,
  before: Choice,
): Work<Choice> {
  const letters = lettersOf();
  const graph = readGraph(sigma.getGraph(), naming, before.placed);
  const whole = seenAt / letters;
  const zooms = {
    far: whole / FURTHEST,
    whole,
    phases: phasesOf(share, seenAt, graph.size),
  };
  yield;
  const by = frame.isOpen
    ? []
    : [
        graph,
        zooms,
        textBy(graph, text),
        frame.of ?? [],
        frame.isPills ?? false,
      ];
  if (yield* isSame(by, before.by)) return before;
  const placed = new Map<string, Kept>();
  const placing = new Placing(graph, zooms, text, frame);
  const find = inTurn(function* (zoom) {
    const found = yield* placing.to(zoom);
    found.forEach((spot, i) => {
      const { x, y } = graph.names[i];
      const before = placed.get(graph.keys[i])?.spot;
      const short = spot.short ?? shortBefore(before, Infinity);
      placed.set(graph.keys[i], { x, y, spot: { ...spot, short } });
    });
  });
  yield* find(whole);
  const drawn = shareIn(zooms.phases, whole);
  const freeFor = (key: string, zoom: number) =>
    placing.freeFor(graph.keys.indexOf(key), zoom);
  return {
    ...{ by, placed, find, freeFor },
    ...{ whole: seenAt, share: drawn, letters },
  };
}

// How far the names reach from their nodes
export const endsOf = ({ placed, share, letters }: Choice): End[] =>
  [...placed.values()].map(({ x, y, spot }) => {
    const { dx, dy } = offOf(spot, share);
    const [half, high] = [spot.w / 2, spot.h / 2];
    return {
      ...{ x, y, from: 0 },
      ...{ right: letters * (half + dx), left: letters * (half - dx) },
      ...{ up: letters * (high + dy), down: letters * (high - dy) },
    };
  });

// In pixels of the zoom that names are placed for
export function frameIn(parts: Parts): Frame {
  const { sigma, middle, covers, letters } = parts;
  const isPills = parts.isPills?.() ?? false;
  const at = middle();
  const by = 1 / letters();
  const { width, height } = sigma.getDimensions();
  const grown = covers().map((cover) => ({
    ...{ x: cover.x * by, y: cover.y * by },
    ...{ width: cover.width * by, height: cover.height * by },
  }));
  return at
    ? {
        ...frameOf({ width: width * by, height: height * by }, at, grown),
        isPills,
      }
    : { shows: () => true, isPills };
}
