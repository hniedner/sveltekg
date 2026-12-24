// What lies under the names of a graph: its lines, its nodes and the heads of its arrows.
import { linesIn, placesIn, sizingOf, type Sizes } from "./cells.js";
import { around, Search, strikes } from "./search.js";
import { GAP, type Spot } from "./spots.js";
import type { Phase } from "./swell.ts";
import { lastOver, leavesThrough, type Disc, type Piece } from "./through.js";

/** An edge as it is drawn: straight from point to point, x and y in turn, between two nodes by their number */
export interface Way {
  readonly points: readonly number[];
  readonly from: number;
  readonly to: number;
}

interface Node {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** What a name may lie over */
export interface Look {
  /** Not arrow heads, nor what is nearer to another node than to its own */
  readonly heads: boolean;
  /** Nothing is free between it and nodes or arrow heads: where all names stand at one side of their nodes */
  readonly near?: boolean;
  /** How much further from its own node it is than others, with the share of its size that the node has */
  readonly beyond: number;
  /** So many lines at most: it is on a ground then, which cuts them */
  readonly most: number;
  /** Those of the node itself are not counted */
  readonly others?: boolean;
}

/** What else no name may cover, at a node by its number: the heads of arrows, and loops */
export interface Mark extends Disc {
  readonly at: number;
}

interface Part extends Piece {
  readonly way: number;
  readonly from: number;
  readonly to: number;
}

// The numbers of the discs without those that are as one before, as on nodes that share their place
function apart(discs: readonly Disc[]): number[] {
  const known = new Set<string>();
  return [...discs.keys()].filter((i) => {
    const { x, y, ox, oy, r } = discs[i];
    const { size } = known;
    return known.add(`${x} ${y} ${ox} ${oy} ${r}`).size > size;
  });
}

// Without those that have no length, as between nodes that share their place
const partsOf = ({ points, from, to }: Way, way: number): Part[] =>
  Array.from({ length: Math.max(0, points.length / 2 - 1) }, (_, i) => {
    const [px, py, qx, qy] = points.slice(2 * i, 2 * i + 4);
    return { px, py, qx, qy, from, to, way };
  }).filter(({ px, py, qx, qy }) => px !== qx || py !== qy);

const from = (
  { px, py, qx, qy }: Piece,
  { x, y }: Node,
  isBack: boolean,
): Piece =>
  isBack
    ? { px: qx - x, py: qy - y, qx: px - x, qy: py - y }
    : { px: px - x, py: py - y, qx: qx - x, qy: qy - y };

const isOf = ({ from, to }: Part, node: number) => from === node || to === node;

/** What there is, and where: the same at every zoom, however large the nodes are drawn and whatever names stand on */
export class Things {
  readonly nodes: readonly Node[];
  readonly parts: readonly Part[];
  readonly discs: readonly Disc[];
  // The same with nothing free around them: made once, as so many are looked at
  readonly bare: readonly Disc[];
  readonly lineCells: Sizes;
  readonly discCells: Sizes;
  /** By the number of the node */
  readonly own: readonly Part[][];
  readonly marks: readonly Mark[][];
  /** How far the discs reach from their places, at most */
  readonly reach: number;

  constructor(
    nodes: readonly Node[],
    ways: readonly Way[],
    marks: readonly Mark[],
  ) {
    this.nodes = nodes;
    // A name is no nearer to another node than to its own
    const around = nodes.map(({ x, y, size }) => ({
      ...{ x, y, ox: 0, oy: 0 },
      ...{ r: size, free: GAP },
    }));
    this.discs = [...around, ...marks];
    this.bare = this.discs.map((disc) => ({ ...disc, free: 0 }));
    const at: Mark[][] = nodes.map(() => []);
    for (const mark of marks) at[mark.at].push(mark);
    this.marks = at;
    this.parts = ways.flatMap(partsOf);
    const own: Part[][] = nodes.map(() => []);
    for (const part of this.parts) {
      own[part.from].push(part);
      own[part.to].push(part);
    }
    this.own = own;
    const sizing = sizingOf(nodes);
    this.lineCells = linesIn(this.parts, sizing);
    this.discCells = placesIn(
      this.discs,
      sizing,
      sizing.isEven ? undefined : apart(this.discs),
    );
    this.reach = this.discs.reduce(
      (most, { ox, oy, r, free }) =>
        Math.max(most, Math.hypot(ox, oy) + r + free),
      0,
    );
  }
}

export class Under {
  readonly #all: Things;
  readonly #phases: readonly Phase[];
  readonly #beside: number;
  #looked = 0;

  constructor(
    nodes: readonly Node[],
    ways: readonly Way[],
    marks: readonly Mark[],
    phases: readonly Phase[],
    /** How far the ground of a name reaches beside it, in pixels: no further than what is free around most things */
    beside = 0,
    all = new Things(nodes, ways, marks),
  ) {
    this.#beside = beside;
    this.#phases = phases;
    this.#all = all;
  }

  /** How many things were looked at so far, which is what takes the time */
  get looked(): number {
    return this.#looked;
  }

  /** Whether a line of the node itself, or the head of an arrow there, is under a place at every zoom */
  isStuck(node: number, spot: Spot): boolean {
    const at = this.#all.nodes[node];
    const [grown] = this.#phases;
    return (
      this.#all.marks[node].some(
        (mark) => lastOver(mark, at.x, at.y, spot, grown) === Infinity,
      ) ||
      this.#all.own[node].some((part) => {
        const { px, py, qx, qy } = from(part, at, part.from !== node);
        return px === 0 && py === 0 && leavesThrough(qx, qy, spot, 1);
      })
    );
  }

  /**
   * For each place of a name a zoom, closer than `floor`, at which a node or an arrow head is under it, or `floor` where
   * none is there or closer
   */
  until(
    node: number,
    spots: readonly Spot[],
    floor: number,
    look: Look,
  ): readonly number[] {
    const at = this.#all.nodes[node];
    const boxes = look.near ? spots.map((it) => this.#withGround(it)) : spots;
    const search = new Search(boxes, floor, this.#phases);
    const count = look.heads ? this.#all.discs.length : this.#all.nodes.length;
    const more = this.#all.reach + look.beyond;
    this.#all.discCells.around(
      at,
      around(at, spots, floor, more),
      () => search.reach(more),
      (index) => {
        this.#looked += 1;
        if (index !== node && index < count)
          search.disc(this.#discFor(index, look), at);
        return search.isDone;
      },
    );
    return search.last;
  }

  /** How many lines run under a place at a zoom or closer, counted to `most`. `others`: without those of the node itself */
  linesUnder(
    node: number,
    spot: Spot,
    zoom: number,
    most: number,
    others = false,
  ): number {
    const at = this.#all.nodes[node];
    const found = new Set<number>();
    const isUnder = strikes(spot, zoom, this.#phases);
    this.#all.lineCells.around(
      at,
      around(at, [spot], zoom, 0),
      () => Infinity,
      (index) => {
        this.#looked += 1;
        const part = this.#all.parts[index];
        if (others && isOf(part, node)) return false;
        const piece = from(part, at, part.to === node);
        if (!found.has(part.way) && isUnder(piece)) found.add(part.way);
        return found.size >= most;
      },
    );
    return found.size;
  }

  // Where nothing is free around other things, what the name stands on must be so by itself
  #withGround(spot: Spot): Spot {
    return { ...spot, w: spot.w + 2 * this.#beside };
  }

  #discFor(index: number, { heads, near, beyond }: Look): Disc {
    if (!heads || near) return this.#all.bare[index];
    const disc = this.#all.discs[index];
    return beyond > 0 && index < this.#all.nodes.length
      ? { ...disc, r: disc.r + beyond }
      : disc;
  }
}
