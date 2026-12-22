// How large nodes are drawn, and how close the view comes, by how far apart they are on the screen.
import type { DrawnNode } from "./graph.ts";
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

/**
 * The share of their size that all nodes, borders and edges are drawn at, where neighbours are usually `apart` pixels
 * from each other and nodes usually have the radius `size`
 */
export const shareAt = (apart: number, size: number): number =>
  Math.min(1, apart / (ROOM * 2 * size));

/** The camera's ratio at the closest view, from how far apart neighbours usually are when it is 1 */
export const closestAt = (apart: number): number =>
  Math.min(CLOSEST, apart / CLOSE);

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

/** The size that the drawing library is told: it multiplies it by the share, and has the least radius as a setting */
export const sizeAt =
  (share: () => number) =>
  (node: DrawnNode, state: NodeState): number =>
    isSingle(state)
      ? radiusOf(node, state, share()) / share()
      : size(node, state);

/** Has the nodes that are singled out drawn anew when the share has changed, which the library asks for no size */
export function keepSingles(
  share: () => number,
  redraw: (keys: string[]) => void,
) {
  let marked: string[] = [];
  let hovered: string[] = [];
  let last = share();
  return {
    mark(keys: string[]) {
      marked = keys;
    },
    hover(...keys: string[]) {
      hovered = keys;
    },
    /** To be called after each time the graph is drawn */
    drawn() {
      const now = share();
      const keys = [...new Set([...marked, ...hovered])];
      if (now !== last && keys.length > 0) redraw(keys);
      last = now;
    },
  };
}
