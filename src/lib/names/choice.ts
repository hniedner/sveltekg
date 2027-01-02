// Which names a drawing shows at which zoom, as they are chosen for its graph and its view.
import type { DrawnGraph } from "../graph.ts";
import type { Naming } from "../layout/naming.ts";
import type { Place } from "../layout/place.ts";
import { FURTHEST } from "../legible.js";
import type { End } from "../room.ts";
import { readGraph, type Kept, type Read } from "./graph.js";
import { shortBefore } from "./named.js";
import type { Name, Standing } from "./named.ts";
import type { Work } from "./parts.ts";
import { Placing } from "./place.js";
import { isSame, widthsOf, type By } from "./same.js";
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
  /** It stands for a layout that has yet to answer */
  readonly isStandIn?: boolean;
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
  /**
   * The middle of the view that shows the whole graph, in the graph. Without it no name is left out for want of room at the
   * edges of that view
   */
  readonly middle: () => Place | undefined;
  /** Whether the graph is drawn to scale */
  readonly isScaled?: () => boolean;
  /** Whether names stand on pills */
  readonly isPills?: () => boolean;
  /** What lies over the view, as its buttons do */
  readonly covers: () => readonly Cover[];
}

export interface Choice {
  /** All that the names were chosen by; undefined where they are not to be seen */
  readonly by: By | undefined;
  readonly placed: ReadonlyMap<string, Kept>;
  /** The graph as it was read for it: of use to the next choice as long as nothing has changed */
  readonly read?: Read | undefined;
  /** Adds those that show at a zoom that names are placed for: they are looked for only then */
  readonly find: (zoom: number) => Work;
  /** Where a label of full size, not of `letters`, has free ground at a node at such a zoom, whatever other names there are */
  readonly freeFor: (
    key: string,
    label: string,
    zoom: number,
    letters: number,
  ) => readonly Spot[];
  /** The zoom at which the graph was whole then */
  readonly whole: number;
  /** Of their size, what nodes were drawn at where the graph was whole, and what letters were */
  readonly share: number;
  readonly letters: number;
}

export const NOTHING: Choice = {
  by: undefined,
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

const enlarged = (text: Text, by: number): Text => ({
  ...text,
  ...{ height: by * text.height, most: by * text.most },
  width: (of) => by * text.width(of),
});

function freeIn(
  placing: Placing,
  keys: readonly string[],
  text: Text,
): Choice["freeFor"] {
  let numbers: ReadonlyMap<string, number> | undefined;
  return (key, label, zoom, letters) => {
    numbers ??= new Map(keys.map((each, i) => [each, i]));
    const index = numbers.get(key);
    return index === undefined
      ? []
      : placing.freeFor(index, label, zoom, enlarged(text, 1 / letters));
  };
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
  { sigma, share, letters: lettersOf, isScaled }: Parts,
  text: Text,
  naming: Naming,
  seenAt: number,
  frame: Frame,
  before: Choice,
): Work<Choice> {
  const letters = lettersOf();
  const graph =
    before.read ?? readGraph(sigma.getGraph(), naming, before.placed);
  const whole = seenAt / letters;
  const zooms = {
    far: whole / FURTHEST,
    whole,
    phases: phasesOf(share, seenAt, graph.size, isScaled),
  };
  yield;
  const rest = [
    ...[graph.keys, zooms, text.most, text.height],
    ...[frame.of, frame.isPills],
  ];
  if (!frame.isOpen && (yield* isSame(graph, rest, text, before.by)))
    return before;
  const placed = new Map<string, Kept>();
  const placing = new Placing(graph, zooms, text, frame);
  const find = inTurn(function* (zoom) {
    const found = yield* placing.to(zoom);
    found.forEach((spot, i) => {
      const { x, y, label } = graph.names[i];
      const before = placed.get(graph.keys[i])?.spot;
      const short = spot.short ?? shortBefore(before, Infinity);
      placed.set(graph.keys[i], { x, y, label, spot: { ...spot, short } });
    });
  });
  yield* find(whole);
  const by = frame.isOpen
    ? undefined
    : { graph, rest, widths: yield* widthsOf(graph, text) };
  return {
    ...{
      by,
      placed,
      read: graph,
      find,
      freeFor: freeIn(placing, graph.keys, text),
    },
    ...{ whole: seenAt, share: shareIn(zooms.phases, whole), letters },
  };
}

export type Shows = (spot: Standing) => boolean;
/** As a name is written where it shows: closer it may be there in full */
export const shownOf = ({ spot }: Kept, shows: Shows): Standing | undefined =>
  [spot, spot.short].find((one) => one && shows(one));

/** How far a name reaches from its node, where that has this share of its size and letters have theirs */
export function endAt(
  { x, y }: Place,
  spot: Spot,
  share: number,
  letters: number,
): End {
  const { dx, dy } = offOf(spot, share);
  const [half, high] = [spot.w / 2, spot.h / 2];
  return {
    ...{ x, y, from: 0 },
    ...{ right: letters * (half + dx), left: letters * (half - dx) },
    ...{ up: letters * (high + dy), down: letters * (high - dy) },
  };
}

export const endsOf = ({ placed, share, letters }: Choice): End[] =>
  [...placed.values()].map((kept) => endAt(kept, kept.spot, share, letters));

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
