// The fields of a drawn node or edge as its state has them. The drawing library asks for each, and again when a state
// changes, so a state costs no style callback and no change of the graph.
import type { DrawnEdge, DrawnNode } from "./graph.ts";
import type { EdgeStyle, NodeStyle } from "./types.ts";

export interface NodeState {
  readonly isHovered: boolean;
  readonly selected: boolean;
  /** The node of the spotlight itself */
  readonly spotlit: boolean;
  readonly muted: boolean;
}
export type EdgeState = Omit<NodeState, "selected" | "spotlit">;

// From the highest to the lowest
const EDGE_STATES = [
  ["isHovered", "hovered"],
  ["muted", "muted"],
] as const;
const NODE_STATES = [["selected", "selected"], ...EDGE_STATES] as const;

/** A field of a node: of the highest state it is in that says something of it, else its own */
export const ofNode =
  <Field extends keyof NodeStyle>(field: Field) =>
  (node: DrawnNode, state: NodeState): NodeStyle[Field] => {
    const found = NODE_STATES.find(
      ([flag, name]) => state[flag] && node.states[name][field] !== undefined,
    );
    return found ? node.states[found[1]][field]! : node[field];
  };

/** The same of an edge */
export const ofEdge =
  <Field extends "color" | "width">(field: Field) =>
  (
    edge: DrawnEdge,
    state: EdgeState,
  ): Pick<EdgeStyle, "color" | "width">[Field] => {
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

/** The hovered node's label is always there, a muted one's never, any other's where there is room */
export const nodeLabel = (_: DrawnNode, { isHovered, muted }: NodeState) =>
  isHovered ? "visible" : muted ? "hidden" : "auto";

/** Only the hovered edge has its label: all of them would cover the graph */
export const edgeLabel = (_: DrawnEdge, { isHovered }: EdgeState) =>
  isHovered ? "visible" : "hidden";

/** What the pointer or the selection singles out is drawn over the other nodes */
export const depth = (_: DrawnNode, { isHovered, selected }: NodeState) =>
  isHovered || selected ? "topNodes" : "nodes";
