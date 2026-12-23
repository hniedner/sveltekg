// Moves nodes that stand well already to where they do less harm: to crossings, to lines through nodes and names, to the
// room that names have.
import {
  boxAt,
  crosses,
  overlap,
  passes,
  type Box,
  type Reach,
} from "./boxes.js";
import type { Place } from "./place.ts";

type Pair = readonly [number, number];

export interface Scene {
  /** Changed in place */
  readonly at: Place[];
  /** Of a node as it is drawn */
  readonly radius: number;
  /** How wide the names are in full, 0 for none */
  readonly names: readonly number[];
  readonly edges: readonly Pair[];
  /** The best length of an edge, if not the shorter the better */
  readonly long?: number;
  /** Where a node may stand, if not anywhere: then it stays in its row */
  readonly isAllowed?: (place: Place) => boolean;
}

/** A name among others is cut where it is wider */
export const WIDEST = 200;
// Half the height of a name, between it and its node, and what is free round a node
const [HIGH, GAP, ROUND] = [8, 4, 6];
// At the right, at the left, above and below
const SIDES: readonly ((width: number, half: number, off: number) => Reach)[] =
  [
    (w, half, off) => [-off, off + w, half, half],
    (w, half, off) => [off + w, -off, half, half],
    (w, half, off) => [w / 2, w / 2, off + 2 * half, -off],
    (w, half, off) => [w / 2, w / 2, -off, off + 2 * half],
  ];
// Of its width in one line, how wide a longer name is in two
const [LONG, TWO] = [90, 0.6];

// Nodes are drawn smaller by how far apart most are, which is about the best length: nearer than such a share of it two
// would be drawn on each other
const LEAST = 0.45;

// What each harm counts; `side` for each side after the first, `long` for a unit of an edge
const COST = {
  cross: 2,
  node: 12,
  near: 12,
  name: 10,
  over: 10,
  cut: 0.6,
  side: 0.1,
  long: 0.004,
};

interface Way {
  readonly reach: Reach;
  /** What it costs besides: a name that is cut, or on another side than the usual one */
  readonly cost: number;
}

/** The ways to write a name that is so wide in full, `off` its node, the usual ones first */
const waysFor = (full: number, off: number): Way[] =>
  ([1, 2] as const)
    .filter((lines) => lines === 1 || full > LONG)
    .flatMap((lines) => {
      const needed = lines === 1 ? full : TWO * full;
      const width = Math.min(WIDEST, needed);
      return SIDES.map((reachOf, i) => ({
        reach: reachOf(width, lines * HIGH, off),
        cost: COST.side * (i + lines) + (needed > width ? COST.cut : 0),
      }));
    });

// Tried so far away at first, each round nearer, and never nearer than the last
const [FAR, NEARER, LAST] = [120, 0.75, 6];

const count = <Item>(items: readonly Item[], is: (item: Item) => boolean) =>
  items.reduce((sum, item) => sum + Number(is(item)), 0);

export class Polish {
  readonly #scene: Scene;
  readonly #random: () => number;
  readonly #cores: Box[];
  readonly #named: (Box | undefined)[];
  readonly #ways: Way[][];
  readonly #own: Pair[][];

  constructor(scene: Scene, random: () => number) {
    this.#scene = scene;
    this.#random = random;
    this.#cores = scene.at.map(({ x, y }) => this.#core(x, y));
    this.#named = scene.at.map(() => undefined);
    this.#ways = scene.names.map((full) =>
      full > 0 ? waysFor(full, scene.radius + GAP) : [],
    );
    this.#own = scene.at.map((_, node) =>
      scene.edges.filter((edge) => edge.includes(node)),
    );
    scene.at.forEach((_, node) => this.#name(node));
  }

  #core(x: number, y: number): Box {
    const reach = this.#scene.radius + ROUND;
    return boxAt(x, y, [reach, reach, reach, reach]);
  }

  // How much others lie over a box of a node
  #crowd(node: number, box: Box): number {
    const over = (other: Box | undefined, index: number) => {
      const by = other && index !== node ? overlap(box, other) : 0;
      return by > 0 ? COST.over * (0.5 + by / (2 * HIGH)) : 0;
    };
    let sum = 0;
    this.#cores.forEach((core, i) => (sum += over(core, i)));
    this.#named.forEach((name, i) => (sum += over(name, i)));
    return sum;
  }

  #nearTo(node: number): number {
    const { at, long = 0 } = this.#scene;
    const { x, y } = at[node];
    const isNear = (other: Place) =>
      Math.hypot(other.x - x, other.y - y) < LEAST * long;
    // It is near itself
    return long > 0 ? COST.near * (count(at, isNear) - 1) : 0;
  }

  // What the lines cost that run through a box, but for the edges `own`
  #through(box: Box, own: readonly Pair[], cost: number): number {
    const { at, edges } = this.#scene;
    const isIn = ([a, b]: Pair) => passes(at[a], at[b], box);
    return cost * count(edges, (edge) => isIn(edge) && !own.includes(edge));
  }

  // What a name costs there, not counted to its end once it is as much as `most`
  #written(node: number, box: Box, cost: number, most: number): number {
    if (cost >= most) return cost;
    const crowd = cost + this.#crowd(node, box);
    return crowd >= most ? crowd : crowd + this.#through(box, [], COST.name);
  }

  // Writes the name the best way; answers with what it costs then
  #name(node: number): number {
    const { x, y } = this.#scene.at[node];
    let least = Infinity;
    for (const { reach, cost } of this.#ways[node]) {
      const box = boxAt(x, y, reach);
      const all = this.#written(node, box, cost, least);
      if (all >= least) continue;
      least = all;
      this.#named[node] = box;
    }
    return least === Infinity ? 0 : least;
  }

  #edge(edge: Pair): number {
    const { at, edges } = this.#scene;
    const [from, to] = [at[edge[0]], at[edge[1]]];
    const isCrossed = (other: Pair) =>
      !other.includes(edge[0]) &&
      !other.includes(edge[1]) &&
      crosses(from, to, at[other[0]], at[other[1]]);
    const isIn = (box: Box | undefined, node: number) =>
      box !== undefined && !edge.includes(node) && passes(from, to, box);
    const nodes = this.#cores.filter(isIn).length;
    const names = this.#named.filter(isIn).length;
    return (
      COST.long *
        Math.abs(
          Math.hypot(to.x - from.x, to.y - from.y) - (this.#scene.long ?? 0),
        ) +
      COST.cross * count(edges, isCrossed) +
      COST.node * nodes +
      COST.name * names
    );
  }

  // Not counted to its end once it is as much as `most`
  #cost(node: number, most = Infinity): number {
    const own = this.#own[node];
    const core = this.#cores[node];
    let sum =
      this.#nearTo(node) +
      this.#crowd(node, core) +
      this.#through(core, own, COST.node);
    for (const edge of own) {
      if (sum >= most) return sum;
      sum += this.#edge(edge);
    }
    return sum >= most ? sum : sum + this.#name(node);
  }

  /** Puts a node there, wherever that is */
  put(node: number, place: Place): void {
    this.#scene.at[node] = place;
    this.#cores[node] = this.#core(place.x, place.y);
  }

  // Somewhere up to so far away, in its row if places are not free
  #near(from: Place, far: number): Place {
    const { isAllowed } = this.#scene;
    const x = from.x + 3 * far * (this.#random() - 0.5);
    if (!isAllowed) return { x, y: from.y + far * (this.#random() - 0.5) };
    const place = { x, y: from.y };
    return isAllowed(place) ? place : from;
  }

  /** Tries places for a node, in the first round far away and in later ones nearer, and keeps the best */
  improve(node: number, round: number, tries = 10): void {
    const far = FAR * NEARER ** round + LAST;
    let best = this.#scene.at[node];
    let least = this.#cost(node);
    for (let i = 0; i < tries; i += 1) {
      const place = this.#near(best, far);
      this.put(node, place);
      const cost = this.#cost(node, least);
      if (cost < least) [least, best] = [cost, place];
    }
    this.put(node, best);
    this.#name(node);
  }
}
