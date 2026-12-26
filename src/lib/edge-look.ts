// How the edges of the drawn graph look: their colour and width, and the way their lines run.
import { edgeKeys } from "./data.js";
import type { DrawnEdge, DrawnGraph, Ranks } from "./graph.ts";
import type { Run } from "./layout/drawn.ts";
import type { Line } from "./layout/line.ts";
import type { Place } from "./layout/place.ts";
import type { Ground, StateStyles, Styles } from "./style.ts";
import type { EdgeStyle, GraphEdge } from "./types.ts";

type Look = Pick<EdgeStyle, "color" | "width">;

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

// Lightness from which dark lines are seen better than light ones, by the usual weights of the channels
const LIGHT = 128;

// As a browser paints it: a colour in a wider notation, as oklch(), is computed to the same text
function painted(color: string): number[] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  // Outside the page an element has no colour, for which the canvas would stay black
  if (!context || color === "") return [];
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha / 255];
}

const RGB = /^rgba?\((.*)\)$/;
const channelsOf = (color: string): number[] =>
  RGB.exec(color)?.[1]
    .match(/[\d.]+/g)
    ?.map(Number) ?? painted(color);

// `color` as a browser computes it. Without a colour, or one that lets the page through, it is light
function groundOf(color: string): Ground {
  const [red, green, blue, alpha = 1] = channelsOf(color);
  const lightness = 0.299 * red + 0.587 * green + 0.114 * blue;
  return alpha > 0 && lightness < LIGHT ? "dark" : "light";
}

// It is asked with each drawing
function groundIn(style: CSSStyleDeclaration): () => Ground {
  let color: string | undefined;
  let ground: Ground = "light";
  return () => {
    if (style.backgroundColor === color) return ground;
    color = style.backgroundColor;
    ground = groundOf(color);
    return ground;
  };
}

/**
 * Answers with how the edges are seen on an element each time it is asked, and tells when that is another way than the
 * last time: there is no event for another ground
 */
export function followSight(
  element: HTMLElement,
  share: () => number,
  changed: (sight: Sight) => void,
): () => Sight {
  const ground = groundIn(getComputedStyle(element));
  let last = FULL;
  return () => {
    const now = {
      ground: ground(),
      share: stepOf(share()),
    };
    const isOther = now.ground !== last.ground || now.share !== last.share;
    last = now;
    if (isOther) changed(now);
    return now;
  };
}

/** The hint has sigma index the edges anew, as it does the nodes: else it throws where it has not yet drawn them */
export const AGAIN = { attributes: ["zIndex" as never] };

// How far beside the straight line the application's own curves have their control point, in lengths of the edge
const CURVED = 0.25;

type Way = Pick<DrawnEdge, "path" | "curvature" | "ranks" | "round">;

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

/** What the application says of an edge goes before what the layout does */
export function lookOf(
  index: number,
  run: Run,
  styles: Pick<Styles, "edges" | "given" | "states" | "onDark">,
  sight: Sight,
): Omit<DrawnEdge, "edge" | "label"> {
  const { edges, given } = styles;
  const own = given[index];
  const lookAt = (seen: Sight) => ({
    ...edges[index],
    ...weightOf(run, seen),
    ...own,
  });
  const { color, width } = lookAt(sight);
  const way = own.curved ? BENT : wayOf(run.line);
  return {
    run,
    color,
    width,
    full: lookAt(FULL).width,
    // What it was before another style goes
    curvature: undefined,
    ranks: undefined,
    round: undefined,
    ...way,
    states: statesIn(styles, sight).edge,
  };
}

/** Tells for each edge in turn whether the same one has come before: real data often have an edge several times */
export function repeats(): (edge: GraphEdge) => boolean {
  const seen = new Set<string>();
  const keyOf = edgeKeys();
  return (edge) => {
    const key = keyOf(edge, edge.type, edge.label);
    const isSeen = seen.has(key);
    seen.add(key);
    return isSeen;
  };
}

// Between two edges of the same nodes: in lengths of the edge, and of two along ranks in units of the layout
const SPREAD = 0.25;
const BESIDE = 5;

// A line that goes round comes to its target from the left, in units of the layout: no nearer than the radius of a node,
// where the target is dragged to it, and from there on further away, as beyond the dot its arrow is seen
const NEAREST = 10;
const LEFT = 26;

function besideIn(ranks: Ranks, source: Place, target: Place): Ranks {
  const long = Math.abs(target[ranks.along] - source[ranks.along]);
  return { ...ranks, aside: long === 0 ? 0 : ranks.apart / long };
}

function roundIn(round: number, source: Place, target: Place): number {
  const high = Math.abs(target.y - source.y);
  if (high === 0) return round;
  const beside = source.x - target.x;
  const left = round * high - beside;
  if (left >= NEAREST) return round;
  const more = ((NEAREST - left) / NEAREST) * (LEFT - NEAREST);
  return (beside + Math.min(LEFT, NEAREST + more)) / high;
}

// What a line is told is a share of its length along an axis, which is another one where its nodes stand elsewhere
function shares(
  { ranks, run: { line } }: DrawnEdge,
  source: Place,
  target: Place,
): Partial<Way> {
  if (ranks) return { ranks: besideIn(ranks, source, target) };
  return line && "round" in line
    ? { round: roundIn(line.round, source, target) }
    : {};
}

const isShare = ({ ranks, round }: DrawnEdge) =>
  round !== undefined || Boolean(ranks?.apart);

/**
 * To be called when nodes stand elsewhere: edges with the same ends stay as far apart as they were, and one that goes
 * round comes to its target from the left
 */
export function keepLines(graph: DrawnGraph): void {
  if (!graph.someEdge((_, edge) => isShare(edge))) return;
  graph.updateEachEdgeAttributes(
    (_key, edge, _source, _target, from, to) =>
      isShare(edge) ? { ...edge, ...shares(edge, from, to) } : edge,
    AGAIN,
  );
}

// Beside the others, by so many steps
function aside(
  graph: DrawnGraph,
  key: string,
  steps: number,
  isBack: boolean,
): Way {
  const { path, ranks, round, curvature = 0 } = graph.getEdgeAttributes(key);
  // Already beside all else: one line for all of them
  if (round !== undefined) return { path };
  if (ranks) return { path, ranks: { ...ranks, apart: steps * BESIDE } };
  // Each to the left of its own way
  const more = (isBack ? -steps : steps) * SPREAD;
  return { path: "curved", curvature: curvature + more };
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
    keys.forEach((key, index) => {
      const steps = index - (keys.length - 1) / 2;
      graph.mergeEdgeAttributes(key, aside(graph, key, steps, isBack(key)));
    });
  }
  keepLines(graph);
}
