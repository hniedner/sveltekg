// How the edges of the drawn graph look: their colour and width, and the way their lines run.
import type { DrawnEdge, DrawnGraph, DrawnNode, Ranks } from "./graph.ts";
import type { Run } from "./layout/drawn.ts";
import type { Line } from "./layout/line.ts";
import type { Place } from "./layout/place.ts";
import { WHITE, type Rgb } from "./colours.js";
import {
  isColor,
  over,
  pageIn,
  rgbOf,
  sideOf,
  type Ground,
  type Sided,
} from "./ground.js";
import type { StateStyles, Styles } from "./style.ts";
import { lookIn } from "./parts.js";
import { EDGE } from "./style-fields.js";
import type { EdgeStyle, LinePath } from "./types.ts";
import { coveredBy } from "./edge-line.js";
import { facing } from "./facing.js";

type Look = Sided<Pick<EdgeStyle, "color" | "width">>;

// Where a layout puts each node under one other, the edges to those are the outline of the graph, and the others are
// lighter: many of them cross. On white and on black ground each has the same contrast
const WEIGHTS: Record<Ground, { main: Required<Look>; other: Look }> = {
  light: {
    main: { color: "#4b5563", width: 2 },
    other: { color: "#949494", width: 1 },
  },
  dark: {
    main: { color: "#d1d5db", width: 2 },
    other: { color: "#6f7785", width: 1 },
  },
};

/** What the graph is drawn on, and at which share of their size its lines are */
export interface Sight {
  readonly ground: Ground;
  readonly share: number;
  /** The colour of what it is drawn on, as three channels; white where nothing is said */
  readonly surface?: readonly number[];
}
export const FULL: Sight = { ground: "light", share: 1 };

/** What the states of nodes and edges change on this ground */
export const statesIn = (
  { states, onDark }: Pick<Styles, "states" | "onDark">,
  { ground }: Sight,
): StateStyles => (ground === "dark" ? onDark : states);

// Lines are styled anew only from one such step to the next while the view is zoomed
const stepOf = (share: number) =>
  2 ** (Math.floor(2 * Math.log2(Math.min(1, Math.max(share, 0.05)))) / 2);

/**
 * Answers with how the edges are seen on an element each time it is asked, and tells when that is another way than the
 * last time: there is no event for another ground
 */
export function followSight(
  element: HTMLElement,
  share: () => number,
  changed: (sight: Sight) => void,
): () => Sight {
  const page = pageIn(element);
  let last = FULL;
  return () => {
    const { ground, surface } = page();
    const now = { ground, surface, share: stepOf(share()) };
    const isOther =
      now.ground !== last.ground ||
      now.share !== last.share ||
      String(now.surface) !== String(last.surface ?? now.surface);
    last = now;
    if (isOther) changed(now);
    return now;
  };
}

/** The hint has sigma index the edges anew, as it does the nodes: else it throws where it has not yet drawn them */
export const AGAIN = { attributes: ["zIndex" as never] };

// How far beside the straight line the application's own curves have their control point, in lengths of the edge
const CURVED = 0.25;

type Way = Pick<
  DrawnEdge,
  "path" | "curvature" | "ranks" | "round" | "further" | "facing"
>;

const STRAIGHT: Way = { path: "line" };
const BENT: Way = { path: "curved", curvature: CURVED };

// The library puts the control point to the left of the way, twice as far aside as the middle of the line
function wayOf(line: Line | undefined): Way {
  if (!line) return STRAIGHT;
  if ("along" in line)
    return { path: "ranks", ranks: { ...line, aside: 0, apart: 0 } };
  if ("round" in line) return { path: "round", round: line.round };
  return line.bend === 0
    ? STRAIGHT
    : { path: "curved", curvature: -2 * line.bend };
}

const facingAlong = (along: "x" | "y"): Way => ({
  path: "ranks",
  facing: along,
  // Until it is told where its nodes stand (`keepLines`)
  ranks: { along, from: 0, to: 1, aside: 0, apart: 0 },
});
const CHOSEN: Record<LinePath, Way> = {
  straight: STRAIGHT,
  curved: BENT,
  horizontal: facingAlong("x"),
  vertical: facingAlong("y"),
};

const chosenBy = ({ path, curved }: Partial<EdgeStyle>): Way | undefined =>
  path ? CHOSEN[path] : curved ? BENT : undefined;

// Dots a few pixels apart are smaller than the heads of such lines
const WIDEST = 5;

// The outline stays a pixel wide where all else is drawn smaller: hairlines of both would look the same
function weightOf({ isMain }: Run, { ground, share }: Sight): Partial<Look> {
  if (isMain === undefined) return {};
  const { main, other } = WEIGHTS[ground];
  return isMain
    ? { ...main, width: Math.min(WIDEST, Math.max(main.width, 1 / share)) }
    : other;
}

// The colour of an edge that nothing but the plain style speaks of, in the outline of a graph that has one
function plainOf(
  { isMain }: Run,
  plain: Partial<EdgeStyle> | undefined,
  sight: Sight,
): Rgb | undefined {
  const main = isMain === undefined ? {} : WEIGHTS[sight.ground].main;
  const { color } = sideOf({ ...EDGE, ...main, ...plain }, sight.ground);
  const { surface } = sight;
  // With none the piece would be a gap
  if (!isColor(color)) return undefined;
  return over(color, surface ? rgbOf(surface) : WHITE);
}

/** What the application says of an edge goes before what the layout does */
export function lookOf(
  index: number,
  run: Run,
  styles: Pick<
    Styles,
    "edges" | "given" | "plain" | "sized" | "states" | "onDark"
  >,
  sight: Sight,
): Omit<DrawnEdge, "edge" | "label"> {
  const { edges, given } = styles;
  const own = given[index];
  const lookAt = (seen: Sight) => ({
    ...edges[index],
    ...weightOf(run, seen),
    ...own,
  });
  const { color, width } = sideOf(lookAt(sight), sight.ground);
  const way = chosenBy(own) ?? wayOf(run.line);
  const { line } = edges[index];
  return {
    run,
    color,
    width,
    line,
    look: styles.sized ? lookIn(own.color && color, line) : "",
    plain: styles.sized && plainOf(run, styles.plain, sight),
    mark: edges[index].mark,
    full: lookAt(FULL).width,
    // What it was before another style goes
    curvature: undefined,
    ranks: undefined,
    round: undefined,
    further: undefined,
    facing: undefined,
    ...way,
    states: statesIn(styles, sight).edge,
  };
}

// Between two edges of the same nodes: in lengths of the edge, and of two along ranks in units of the layout
const SPREAD = 0.25;
const BESIDE = 5;
// Where one of them is struck, as far as its strokes reach and a little more
const BESIDE_STRUCK = 16;

// A line that goes round comes to its target from the left, in units of the layout: no nearer than the radius of a node,
// where the target is dragged to it, and from there on further away, as beyond the dot its arrow is seen
const NEAREST = 10;
const LEFT = 26;

function besideIn(ranks: Ranks, source: Place, target: Place): Ranks {
  const way = target[ranks.along] - source[ranks.along];
  // To the left of its own way, which is another side of an upright one than of a level one
  const turned = ranks.along === "x" ? way : -way;
  const long = ranks.isTurning ? turned : Math.abs(way);
  return { ...ranks, aside: long === 0 ? 0 : ranks.apart / long };
}

function roundIn(
  usual: number,
  further: number,
  source: Place,
  target: Place,
): number {
  const high = Math.abs(target.y - source.y);
  if (high === 0) return usual;
  const round = usual + further / high;
  const beside = source.x - target.x;
  const left = round * high - beside;
  if (left >= NEAREST) return round;
  const more = ((NEAREST - left) / NEAREST) * (LEFT - NEAREST);
  return (beside + Math.min(LEFT, NEAREST + more)) / high;
}

// The head of an arrow, in widths of its line
const HEAD = 5;

const ranksIn = (
  ranks: Ranks,
  { facing: along, full }: DrawnEdge,
  source: DrawnNode,
  target: DrawnNode,
): Ranks =>
  along
    ? facing(along, source, target, ranks.apart, HEAD * full)
    : besideIn(ranks, source, target);

// What a line is told is a share of its length along an axis, which is another one where its nodes stand elsewhere
function shares(
  edge: DrawnEdge,
  source: DrawnNode,
  target: DrawnNode,
): Partial<Way> {
  const { ranks, further = 0, run } = edge;
  const { line } = run;
  if (ranks) return { ranks: ranksIn(ranks, edge, source, target) };
  return line && "round" in line
    ? { round: roundIn(line.round, further, source, target) }
    : {};
}

const isShare = ({ ranks, round, facing: along }: DrawnEdge) =>
  along !== undefined || round !== undefined || Boolean(ranks?.apart);

const isTold = (edge: DrawnEdge, source: DrawnNode, target: DrawnNode) =>
  isShare(edge) ||
  edge.covered !== undefined ||
  coveredBy(edge, source, target) !== undefined;

function kept(edge: DrawnEdge, source: DrawnNode, target: DrawnNode) {
  const now = { ...edge, ...shares(edge, source, target) };
  return { ...now, covered: coveredBy(now, source, target) };
}

/**
 * To be called when nodes stand elsewhere: edges with the same ends stay as far apart as they were, and one that goes
 * round comes to its target from the left. How much of one is in the box at its end is told anew
 */
export function keepLines(graph: DrawnGraph): void {
  if (!graph.someEdge((_, edge, _s, _t, from, to) => isTold(edge, from, to)))
    return;
  graph.updateEachEdgeAttributes(
    (_key, edge, _source, _target, from, to) =>
      isTold(edge, from, to) ? kept(edge, from, to) : edge,
    AGAIN,
  );
}

/** How far an edge is from the others with its ends, in units of the layout: from the middle of all, or from the first */
interface Apart {
  readonly beside: number;
  readonly further: number;
  /** Whether that is to the left of its own way */
  readonly isTurning: boolean;
}

// Beside the others, by so many steps
function aside(
  graph: DrawnGraph,
  key: string,
  steps: number,
  isBack: boolean,
  { beside, further, isTurning }: Apart,
): Way {
  const { path, ranks, round, curvature = 0 } = graph.getEdgeAttributes(key);
  // Already beside all else: one line for all of them, unless its strokes would be taken for those of each
  if (round !== undefined) return { path, further };
  if (ranks) return { path, ranks: { ...ranks, apart: beside, isTurning } };
  // Each to the left of its own way
  const more = (isBack ? -steps : steps) * SPREAD;
  return { path: "curved", curvature: curvature + more };
}

// By how many steps one along an axis is beside the line of one alone. Lines of a layout are at fixed sides of it, as all
// its ranks follow one direction. One that faces its nodes may be dragged round them, and is to the left of its own way:
// with such a one among them all are, or two would lie on each other
function sideOn(
  { ranks }: DrawnEdge,
  index: number,
  steps: number,
  { isBack, isTurning }: { isBack: boolean; isTurning: boolean },
): number {
  if (isTurning) return isBack ? -steps : steps;
  return ranks?.isLeft ? -index : steps;
}

/**
 * Puts the edges between the same two nodes beside each other, evenly about the line of one. The drawing library would do
 * so by itself, but the names must know where the lines run
 */
export function spreadEdges(graph: DrawnGraph): void {
  const pairs = new Map<string, string[]>();
  graph.forEachEdge((key, _, source, target) => {
    if (source === target) return;
    const pair =
      source < target ? `${source} ${target}` : `${target} ${source}`;
    const there = pairs.get(pair);
    if (there) there.push(key);
    else pairs.set(pair, [key]);
  });
  for (const [pair, keys] of pairs) {
    if (keys.length < 2) continue;
    const [first] = pair.split(" ");
    const isBack = (key: string) => graph.source(key) !== first;
    // How far each is curved already, to one side of both: a step the other way could put it on the next one
    const bent = (key: string) => {
      const { curvature = 0 } = graph.getEdgeAttributes(key);
      return isBack(key) ? -curvature : curvature;
    };
    keys.sort((a, b) => bent(a) - bent(b));
    const isStruck = keys.some((key) => graph.getEdgeAttribute(key, "mark"));
    const isTurning = keys.some((key) => graph.getEdgeAttribute(key, "facing"));
    keys.forEach((key, index) => {
      const steps = index - (keys.length - 1) / 2;
      const edge = graph.getEdgeAttributes(key);
      const side = sideOn(edge, index, steps, {
        isBack: isBack(key),
        isTurning,
      });
      const apart = {
        beside: side * (isStruck ? BESIDE_STRUCK : BESIDE),
        further: isStruck ? index * BESIDE_STRUCK : 0,
        isTurning,
      };
      const way = aside(graph, key, steps, isBack(key), apart);
      graph.mergeEdgeAttributes(key, way);
    });
  }
  keepLines(graph);
}
