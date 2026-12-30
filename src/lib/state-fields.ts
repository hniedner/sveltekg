// The fields of a drawn node or edge as its state has them. The drawing library asks for each, and again when a state
// changes, so a state costs no style callback and no change of the graph.
import type { DrawnEdge, DrawnNode } from "./graph.ts";
import type { Sided } from "./ground.ts";
import type { EdgeStyle, NodeStyle } from "./types.ts";

type OfNode = Sided<NodeStyle>;
type OfEdge = Sided<Pick<EdgeStyle, "color" | "width">>;

export interface NodeState {
  /** It looks hovered, which the package itself says (pointing.ts): sigma has nodes hovered that only pass the pointer */
  readonly pointed: boolean;
  readonly selected: boolean;
  /** The node of the spotlight itself */
  readonly spotlit: boolean;
  readonly muted: boolean;
}
export interface EdgeState {
  readonly isHovered: boolean;
  readonly muted: boolean;
  /** It looks hovered from outside */
  readonly pointed?: boolean;
  readonly selected?: boolean;
}

// From the highest to the lowest
const EDGE_STATES = [
  ["selected", "selected"],
  ["pointed", "hovered"],
  ["isHovered", "hovered"],
  ["muted", "muted"],
] as const;
const NODE_STATES = [
  ["selected", "selected"],
  ["pointed", "hovered"],
  ["muted", "muted"],
] as const;

/** A field of a node: of the highest state it is in that says something of it, else its own */
export const ofNode =
  <Field extends keyof OfNode>(field: Field) =>
  (node: DrawnNode, state: NodeState): OfNode[Field] => {
    const found = NODE_STATES.find(
      ([flag, name]) => state[flag] && node.states[name][field] !== undefined,
    );
    return found ? node.states[found[1]][field]! : node[field];
  };

/** The same of an edge */
export const ofEdge =
  <Field extends "color" | "width">(field: Field) =>
  (edge: DrawnEdge, state: EdgeState): OfEdge[Field] => {
    const found = EDGE_STATES.find(
      ([flag, name]) => state[flag] && edge.states[name][field] !== undefined,
    );
    return found ? edge.states[found[1]][field]! : edge[field];
  };

// Sigma draws an edge half as wide as its size, and a border half as wide as it is told (measured, 4.1.2). A border is
// told as a share of the node's radius, with which it then goes
export const doubled =
  <Drawn, State>(width: (drawn: Drawn, state: State) => number) =>
  (drawn: Drawn, state: State): number =>
    2 * width(drawn, state);

export const borderShare = doubled(
  (node: DrawnNode, state: NodeState) =>
    ofNode("borderWidth")(node, state) / ofNode("size")(node, state),
);

/** What the pointer or the selection singles out is drawn over the other nodes */
export const depth = (_: DrawnNode, { pointed, selected }: NodeState) =>
  pointed || selected ? "topNodes" : "nodes";

/** So is the edge under the pointer or pointed at, from node to node, and the chosen one */
export const edgeDepth = (
  _: DrawnEdge,
  { isHovered, pointed, selected }: EdgeState,
) => (isHovered || pointed || selected ? "topEdges" : "edges");
