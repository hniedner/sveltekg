// Which names a drawing shows, as they were chosen last, and when they are chosen anew.
import type { DrawnGraph } from "../graph.ts";
import type { Naming } from "../layout/naming.ts";
import type { Place } from "../layout/place.ts";
import { FURTHEST, lettersAt } from "../legible.js";
import type { End } from "../room.ts";
import { readGraph, type Kept } from "./graph.js";
import type { Name, Standing } from "./named.ts";
import { Placing } from "./place.js";
import { offOf, type Text } from "./spots.js";
import { phasesOf, shareIn } from "./swell.js";

// The names are chosen anew where the whole graph is drawn so many times larger or smaller, as in another window
const OTHER = 1.25;
// A step of the ladder may be the zoom itself, but for the last digits
const NEARLY = 1 + 1e-6;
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
  /** What lies over the view, as its buttons do */
  readonly covers: () => readonly Cover[];
}

interface Choice {
  readonly placed: ReadonlyMap<string, Kept>;
  /** Adds those that show at a zoom that names are placed for: they are looked for only then */
  readonly find: (zoom: number) => void;
  /** The zoom at which the graph was whole then */
  readonly whole: number;
  /** Of their size, what nodes were drawn at where the graph was whole, and what letters were */
  readonly share: number;
  readonly letters: number;
}

const NOTHING: Choice = {
  placed: new Map(),
  find: () => undefined,
  ...{ whole: 0, share: 1, letters: 1 },
};
const BY_EDGES: Naming = {
  order: [],
  ranks: new Map(),
  parents: new Map(),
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
  /** Names that are not looked for */
  readonly isLeftOut?: (name: Name) => boolean;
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
const isNone = (naming: Naming, isAgain: boolean) =>
  isAgain ? !isColumn(naming) : isCrowd(naming);

// Before the view has room for the names
const ANY: Frame = { shows: () => true, isOpen: true };
const SURE: Frame = { ...ANY, isLeftOut: ({ marked }) => !marked };

// Where letters are smaller all is as it would be with letters of full size that much closer: names are placed for that
function choose(
  { sigma, share, letters: lettersOf }: Parts,
  text: Text,
  naming: Naming,
  seenAt: number,
  frame: Frame,
  before: Choice,
): Choice {
  const letters = lettersOf();
  const graph = readGraph(sigma.getGraph(), naming, before.placed);
  const whole = seenAt / letters;
  const zooms = {
    far: whole / FURTHEST,
    whole,
    phases: phasesOf(share, seenAt, graph.size),
  };
  const placed = new Map<string, Kept>();
  const placing = new Placing(graph, zooms, text, frame);
  const find = (zoom: number) =>
    placing.to(zoom).forEach((spot, i) => {
      const { x, y } = graph.names[i];
      const before = placed.get(graph.keys[i])?.spot;
      const short = before && before.from < Infinity ? before : undefined;
      placed.set(graph.keys[i], { x, y, spot: { ...spot, short } });
    });
  find(whole);
  const drawn = shareIn(zooms.phases, whole);
  return { placed, find, whole: seenAt, share: drawn, letters };
}

// How far the names reach from their nodes
const endsOf = ({ placed, share, letters }: Choice): End[] =>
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
function frameIn({ sigma, middle, covers, letters }: Parts): Frame {
  const at = middle();
  const by = 1 / letters();
  const { width, height } = sigma.getDimensions();
  const grown = covers().map((cover) => ({
    ...{ x: cover.x * by, y: cover.y * by },
    ...{ width: cover.width * by, height: cover.height * by },
  }));
  return at
    ? frameOf({ width: width * by, height: height * by }, at, grown)
    : { shows: () => true };
}

export function chooser(parts: Parts, textIn: () => Text) {
  const { sigma } = parts;
  let choice = NOTHING;
  let isStale = true;
  let movement: Movement = { arrived: true };
  let naming = BY_EDGES;
  // Until the nodes that settle are where they belong
  let isHidden = false;
  // Until it is known how large the whole graph is seen, which `ends` is asked for
  let isUnseen = false;
  const isOther = (now: number) =>
    now > choice.whole * OTHER || choice.whole > now * OTHER;
  const isEarly = () => !movement.arrived || isUnseen;
  const again = (whole: number) => {
    choice = choose(parts, textIn(), naming, whole, frameIn(parts), choice);
    isStale = isHidden = false;
  };
  const letters = () => lettersAt(choice.letters, sigma.getCamera().ratio);
  return {
    /** Answers with what brings back those that are chosen now */
    keep() {
      const before = [choice, isStale] as const;
      return () => void ([choice, isStale] = before);
    },
    stale() {
      isStale = true;
    },
    moved(now: Movement) {
      movement = now;
      naming = now.naming ?? naming;
      isStale = true;
      if (now.anew) [choice, isUnseen] = [NOTHING, true];
      isHidden ||= now.settling === true;
    },
    /** Those chosen before go along while the nodes move */
    refresh(zoom: number): void {
      const now = zoom * sigma.getCamera().ratio;
      // It is 0 where a side is as long as the margins around the graph: no name has room, and to find that out takes long
      if (now <= 0 || isEarly()) return;
      if (isStale || isOther(now)) again(now);
      choice.find(zoom / letters());
    },
    /**
     * How far the names reach that would show in a view that has room for them; none while the nodes are on their way.
     * `isAgain`: only of those in one column that show in any case
     */
    ends(this: void, whole: number, isAgain = false): End[] {
      // Those that are drawn then fit into the view
      [isStale, isUnseen] = [true, false];
      const frame = isAgain ? SURE : ANY;
      if (!movement.arrived || isNone(naming, isAgain)) return [];
      return endsOf(choose(parts, textIn(), naming, whole, frame, choice));
    },
    placed: () => choice.placed,
    letters,
    shows: ({ from }: Standing, zoom: number) =>
      !isHidden && from <= (zoom / letters()) * NEARLY,
  };
}
