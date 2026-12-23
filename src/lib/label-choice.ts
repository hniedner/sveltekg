// Which labels show at which zoom, where there is no room for all. A zoom is in pixels to one unit of the graph. Labels
// keep their size on the screen while distances grow, so each has one zoom from which it shows: nothing flickers while
// the view moves, and the picture depends on the graph and the view alone.
import { shorten } from "./label-text.js";

export interface Labelled {
  /** Where the node is, in the graph's units */
  readonly x: number;
  readonly y: number;
  readonly label: string;
  /** The radius of the node at its full size, in pixels: its label begins there */
  readonly size: number;
  /** Those with more edges come first */
  readonly edges: number;
}

/** What a text takes on the screen, in pixels */
export interface TextSize {
  readonly width: (text: string) => number;
  readonly height: number;
}

interface Box {
  readonly x: number;
  readonly y: number;
  /** How far the label's middle is right of the node, in pixels */
  readonly shift: number;
  readonly width: number;
  readonly height: number;
}

/** Between a node at its full size and its label, in pixels */
export const GAP = 4;
const STEPS = 12;
// Between two labels in pixels, at the furthest step and at the closest: a graph seen whole is no wall of text
const FAR_ROOM = 40;
const NEAR_ROOM = 4;

/** The zooms at which labels may begin to show, evenly from the furthest to the closest */
export const ladderOf = (far: number, near: number): number[] =>
  Array.from(
    { length: STEPS },
    (_, step) => far * (near / far) ** (step / (STEPS - 1)),
  );

// The zooms between which two things are less than `reach` pixels apart along one axis: they stand `distance` units
// apart, and `shift` pixels besides
function within(
  distance: number,
  shift: number,
  reach: number,
): [number, number] {
  if (distance === 0)
    return Math.abs(shift) < reach ? [0, Infinity] : [Infinity, 0];
  const ends = [(-reach - shift) / distance, (reach - shift) / distance];
  return [Math.min(...ends), Math.max(...ends)];
}

/**
 * Whether two labels come closer than `room` pixels to each other at a zoom or at any closer one. Between nodes of
 * different sizes they may be apart, meet on the way in, and be apart again
 */
export function meets(a: Box, b: Box, zoom: number, room: number): boolean {
  const [left, right] = within(
    a.x - b.x,
    a.shift - b.shift,
    (a.width + b.width) / 2 + room,
  );
  const [top, bottom] = within(a.y - b.y, 0, (a.height + b.height) / 2 + room);
  return Math.max(left, top, zoom) < Math.min(right, bottom);
}

// Finds the boxes near another by squares as large as two that meet can be apart, at one zoom
class Squares {
  readonly #boxes = new Map<number, Box[]>();
  readonly #zoom: number;
  readonly #width: number;
  readonly #height: number;

  constructor(zoom: number, width: number, height: number) {
    this.#zoom = zoom;
    this.#width = width;
    this.#height = height;
  }

  // One number for a square. Two squares that share one, as very far from each other, cost a comparison and no more
  #at({ x, y }: Box, right = 0, down = 0): number {
    const column = Math.floor((x * this.#zoom) / this.#width) + right;
    const row = Math.floor((y * this.#zoom) / this.#height) + down;
    return column * 1_000_003 + row;
  }

  add(box: Box): void {
    const at = this.#at(box);
    const there = this.#boxes.get(at);
    if (there) there.push(box);
    else this.#boxes.set(at, [box]);
  }

  some(box: Box, meet: (other: Box) => boolean): boolean {
    for (const right of [-1, 0, 1])
      for (const down of [-1, 0, 1])
        if (this.#boxes.get(this.#at(box, right, down))?.some(meet))
          return true;
    return false;
  }
}

const boxOf = (
  { x, y, label, size }: Labelled,
  { width, height }: TextSize,
): Box => {
  const wide = width(shorten(label, width));
  return { x, y, shift: size + wide / 2, width: wide, height };
};

// How far apart the nodes of two labels that meet can be, along the line of writing
function widestReach(boxes: readonly Box[]): number {
  let width = 0;
  let least = Infinity;
  let most = 0;
  for (const box of boxes) {
    width = Math.max(width, box.width);
    least = Math.min(least, box.shift);
    most = Math.max(most, box.shift);
  }
  return width + most - least;
}

type Meets = typeof meets;

// The largest node of each place: a layout of the application's own may leave many on one, which the others lie within
function largestOf(nodes: readonly Labelled[]): Labelled[] {
  const at = new Map<string, Labelled>();
  for (const node of nodes) {
    const place = `${node.x} ${node.y}`;
    if (node.size > (at.get(place)?.size ?? -1)) at.set(place, node);
  }
  return [...at.values()];
}

// Whether a label would lie over a node, there or closer
function overNodes(nodes: readonly Labelled[], text: TextSize, meet: Meets) {
  const discs = largestOf(nodes).map(({ x, y, size }) => ({
    x,
    y,
    shift: 0,
    width: 2 * size,
    height: 2 * size,
  }));
  const largest = discs.reduce((most, { width }) => Math.max(most, width), 0);
  return (zoom: number, reach: number) => {
    const squares = new Squares(
      zoom,
      reach + GAP + largest,
      (text.height + largest) / 2,
    );
    discs.forEach((disc) => squares.add(disc));
    return (box: Box) => {
      const label = { ...box, shift: box.shift + GAP };
      return squares.some(label, (disc) => meet(label, disc, zoom, 0));
    };
  };
}

/**
 * The zoom of the ladder from which each node's label shows; Infinity for one that never does. From far to near, a label
 * that shows stays, and those that fit are added, of the nodes with the most edges first. Those that begin at the zoom
 * `clear` or closer lie over no node either
 */
export function zoomsOf(
  nodes: readonly Labelled[],
  ladder: readonly number[],
  text: TextSize,
  meet = meets,
  clear = Infinity,
): number[] {
  const from = nodes.map(() => Infinity);
  let waiting = nodes
    .map(({ label, edges }, index) => ({ label, edges, index }))
    .filter(({ label }) => label !== "")
    .sort((a, b) => b.edges - a.edges)
    .map(({ index }) => ({ index, box: boxOf(nodes[index], text) }));
  const reach = widestReach(waiting.map(({ box }) => box));
  const furthest = waiting.reduce(
    (most, { box }) => Math.max(most, box.shift + box.width / 2),
    0,
  );
  const over = overNodes(nodes, text, meet);
  const shown: Box[] = [];
  ladder.forEach((zoom, step) => {
    const share = step / Math.max(1, ladder.length - 1);
    const room = FAR_ROOM + (NEAR_ROOM - FAR_ROOM) * share;
    const squares = new Squares(zoom, reach + room, text.height + room);
    shown.forEach((box) => squares.add(box));
    const isOver = zoom >= clear ? over(zoom, furthest) : () => false;
    const isTaken = (box: Box) =>
      squares.some(box, (other) => meet(box, other, zoom, room)) || isOver(box);
    waiting = waiting.filter(({ index, box }) => {
      if (isTaken(box)) return true;
      from[index] = zoom;
      squares.add(box);
      shown.push(box);
      return false;
    });
  });
  return from;
}
