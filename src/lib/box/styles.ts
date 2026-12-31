// The boxes of a look, `graphStyle.nodeTypes[type].box`, as far as they are needed without a drawing: which types have
// one, and what their notes say. Whether it can be used, and all that a drawn box needs, is loaded when a graph has one
// (sizer.ts).
import { quiet, type GraphData } from "../data.js";
import { kept } from "../label-text.js";
import { own } from "../own.js";
import { isNamed, type Fields } from "../style-fields.js";
import { valueOf } from "../rules.js";
import {
  nodeStyler,
  ofType,
  resolveStyles,
  type StyleRules,
} from "../style.js";
import type { GraphNode, NodeBox } from "../types.ts";

/** The text of a node's note, from its field of that name or else from its `data` */
function noteIn(node: GraphNode, by: string): string | undefined {
  const value = valueOf(own<Fields>(node), by);
  return typeof value === "boolean" || value === undefined || value === ""
    ? undefined
    : kept(String(value));
}

/** A node's name with its note after it, as it is read and heard */
export const noted = (name: string, note: string | undefined): string => {
  if (note === undefined) return name;
  return name ? `${name}, ${note}` : note;
};

/** The boxes of the types that the nodes have, hidden ones too */
export function boxStyles(rules: StyleRules, { nodes }: GraphData) {
  const { graphStyle } = rules;
  const types = quiet(() => graphStyle?.nodeTypes);
  // What a type says of a box, usable or not
  const said = (type: string | undefined): unknown =>
    quiet(() => ofType(types, type, () => undefined)?.box);
  const of = ({ type }: Pick<GraphNode, "type">) => {
    const box = said(type);
    return isNamed(box) ? (box as NodeBox) : undefined;
  };
  return {
    of,
    given: graphStyle,
    styleOf: nodeStyler(rules),
    /** Whether a node has a type that says something of boxes, hidden as it may be */
    isAny: nodes.some(({ type }) => said(type) !== undefined),
    note: (node: GraphNode) => {
      const by = quiet(() => of(node)?.noteBy);
      return typeof by === "string" ? noteIn(node, by) : undefined;
    },
  };
}

export type BoxStyles = ReturnType<typeof boxStyles>;

/**
 * The label and type that the button over a node is called by. A box is called as its entry in the graph as text: with its
 * note, and with its type only where the types tell the nodes apart (`typed`)
 */
export const calledBy =
  (boxes: Pick<BoxStyles, "of" | "note">, typed: boolean) =>
  (node: GraphNode): [label: string, type: string | undefined] => {
    const label = String(node.label ?? "");
    if (!boxes.of(node)) return [label, node.type];
    return [noted(label, boxes.note(node)), typed ? node.type : undefined];
  };

/** How the graph looks, and which of its nodes are boxes: of those that are hidden too */
export const looksOf = (
  visible: GraphData,
  rules: StyleRules & { readonly all: GraphData },
) => ({
  styles: resolveStyles(visible, rules),
  boxes: boxStyles(rules, rules.all),
});
