// How large nodes are drawn, and how close the view comes, by how far apart they are on the screen.
import type { DrawnGraph, DrawnNode } from "./graph.ts";
import { ofNode, type NodeState } from "./state-fields.js";

// Between two nodes that are drawn at their size: so many of their diameters, and in pixels at the closest view
const ROOM = 2.5;
const CLOSE = 160;
/** The least radius a node is drawn with, in pixels, to be seen and to be hit with the pointer: where that is room */
export const DOT = 2.5;
/** So many times as large as its share a node is drawn for that at most: more, and dots would lie on each other */
export const DOTTED = 1.35;
// The least share of its size for a node that is singled out
const SINGLE = 0.8;
/** The closest view of a graph that has room, as the camera's ratio: 1 for the whole graph and less when closer */
export const CLOSEST = 1 / 20;
/** The furthest view */
export const FURTHEST = 4;

// Graphs of so many nodes are seen whole with smaller nodes and letters, or most of their names have no room. They have
// their size again after the first steps closer. A smaller graph has room, a larger one is dots in any case
const MIDDLING = { from: 40, to: 150 };
// Of the view in which `from` nodes have room; fewer have it in a smaller one
const AREA = 1280 * 720;
interface Sides {
  readonly width: number;
  readonly height: number;
}
const isMiddling = (count: number, { width, height }: Sides) =>
  count * AREA > MIDDLING.from * width * height && count <= MIDDLING.to;
const SMALLER = 0.6;
const LETTERS = 0.85;
/** No letters are written smaller, in pixels */
const LEAST = 11;

/** The most that a graph of so many nodes draws of their size, at a ratio of the camera */
export const mostAt = (count: number, view: Sides, ratio: number): number =>
  isMiddling(count, view) ? Math.min(1, SMALLER / ratio) : 1;

/** The share of their size that letters have where a graph of so many nodes is seen whole, from the font's in pixels */
export const lettersOf = (count: number, view: Sides, font: number): number =>
  isMiddling(count, view) ? Math.min(1, Math.max(LETTERS, LEAST / font)) : 1;

/** The same at a ratio of the camera: they grow with the distances until they have their size */
export const lettersAt = (least: number, ratio: number): number =>
  Math.min(1, Math.max(least, least / ratio));

/**
 * The share of their size that all nodes, borders and edges are drawn at, where neighbours are usually `apart` pixels
 * from each other and nodes usually have the radius `size`
 */
export function shareAt(apart: number, size: number): number {
  const needed = ROOM * 2 * size;
  return apart >= needed ? 1 : apart / needed;
}

/** The same share for nodes of this radius, but enough for dots */
export const dottedAt = (share: number, size: number): number =>
  Math.max(share, Math.min(DOT / size, DOTTED * share));

/** The camera's ratio at the closest view, from how far apart neighbours usually are when it is 1, and their radius */
export const closestAt = (apart: number, size = 0): number =>
  Math.min(CLOSEST, apart / Math.max(CLOSE, ROOM * 2 * size));

/** The radius of a node in pixels; one that is singled out stays large in a crowd */
export const radiusAt = (
  size: number,
  share: number,
  single: boolean,
): number => Math.max(size * share, single ? size * SINGLE : 0);

const size = ofNode("size");
const isSingle = ({ pointed, selected, spotlit }: NodeState) =>
  pointed || selected || spotlit;

/** The radius a node is drawn with in its state */
export const radiusOf = (
  node: DrawnNode,
  state: NodeState,
  share: number,
): number =>
  // Drawn to scale, what is beside each other at 1:1 is so at every zoom
  radiusAt(size(node, state), share, !node.isScaled && isSingle(state));

/** The same of a node that is drawn, by its key */
export const radiusIn = (
  sigma: {
    getGraph(): DrawnGraph;
    getNodeState(key: string): NodeState;
  },
  key: string,
  share: number,
): number =>
  radiusOf(
    sigma.getGraph().getNodeAttributes(key),
    sigma.getNodeState(key),
    share,
  );

/**
 * The sizes that the drawing library is told: it multiplies them by the share, and has the least radius as a setting. It
 * asks for none again when the share changes, so the few nodes that are singled out are then drawn anew
 */
export function keepSingles(
  share: () => number,
  isDrawn: (key: string) => boolean,
  redraw: (keys: string[]) => void,
) {
  let marked: string[] = [];
  let hovered: string[] = [];
  // At which such nodes were told their size, or all of them were right
  let told = new Set([share()]);
  return {
    size(this: void, node: DrawnNode, state: NodeState): number {
      if (node.isScaled || !isSingle(state)) return size(node, state);
      const now = share();
      told.add(now);
      return radiusOf(node, state, now) / now;
    },
    mark(keys: string[]) {
      marked = keys;
    },
    hover(...keys: string[]) {
      hovered = keys;
    },
    /** To be called after each time the graph is drawn */
    drawn() {
      const now = share();
      const isStale = [...told].some((before) => before !== now);
      told = new Set([now]);
      if (!isStale) return;
      // The graph may be another one by now
      const keys = [...new Set([...marked, ...hovered])].filter(isDrawn);
      if (keys.length > 0) redraw(keys);
    },
  };
}
