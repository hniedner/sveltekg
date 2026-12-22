// How large nodes are drawn, and how close the view comes, by how far apart they are on the screen.
import type { DrawnGraph, DrawnNode } from "./graph.ts";
import { ofNode, type NodeState } from "./state-fields.js";

// Between two nodes that are drawn at their size: so many of their diameters, and in pixels at the closest view
const ROOM = 2.5;
const CLOSE = 160;
/** The least radius a node is drawn with, in pixels: enough to be hit with the pointer */
export const DOT = 2.5;
// The least share of its size for a node that is singled out
const SINGLE = 0.8;
/** The closest view of a graph that has room, as the camera's ratio: 1 for the whole graph and less when closer */
export const CLOSEST = 1 / 20;
/** The furthest view */
export const FURTHEST = 4;

/**
 * The share of their size that all nodes, borders and edges are drawn at, where neighbours are usually `apart` pixels
 * from each other and nodes usually have the radius `size`
 */
export function shareAt(apart: number, size: number): number {
  const needed = ROOM * 2 * size;
  return apart >= needed ? 1 : apart / needed;
}

/** The camera's ratio at the closest view, from how far apart neighbours usually are when it is 1, and their radius */
export const closestAt = (apart: number, size = 0): number =>
  Math.min(CLOSEST, apart / Math.max(CLOSE, ROOM * 2 * size));

/** The radius of a node in pixels; one that is singled out stays large in a crowd */
export const radiusAt = (
  size: number,
  share: number,
  single: boolean,
): number => Math.max(DOT, size * share, single ? size * SINGLE : 0);

const size = ofNode("size");
const isSingle = ({ isHovered, selected, spotlit }: NodeState) =>
  isHovered || selected || spotlit;

/** The radius a node is drawn with in its state */
export const radiusOf = (
  node: DrawnNode,
  state: NodeState,
  share: number,
): number => radiusAt(size(node, state), share, isSingle(state));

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
      if (!isSingle(state)) return size(node, state);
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
