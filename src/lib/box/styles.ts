// The boxes of a look, `graphStyle.nodeTypes[type].box`, as far as they are needed without a drawing: which nodes are
// boxes, and what their notes say. What only a drawn box needs is loaded when a graph has one (sizer.ts).
import { givenOf, quiet, type GraphData } from "../data.js";
import { kept as keptText, written } from "../label-text.js";
import { own } from "../own.js";
import { hasColumn } from "../rules.js";
import {
  isNamed,
  kept,
  keptOr,
  read,
  type Fields,
  type Report,
} from "../style-fields.js";
import { nodeStyler, resolveStyles, type StyleRules } from "../style.js";
import type { DataIssue, GraphNode, GraphStyle, NodeBox } from "../types.ts";

/** Whether a field of a box can take a value */
export const BOX_FIELDS: Readonly<
  Record<keyof NodeBox, (value: unknown) => unknown>
> = {
  maxWidth: (value) =>
    typeof value === "number" && value >= 40 && value <= 400
      ? value
      : undefined,
  noteBy: (value) =>
    typeof value === "string" && value !== "" ? value : undefined,
  textColor: (value) => kept("color", value),
};

type Tell = (field: string, value: unknown) => void;

// Each field once; what cannot be used is left out and told
function checked(box: unknown, tell: Tell): NodeBox | undefined {
  if (box === undefined) return undefined;
  if (!isNamed(box)) return void tell("box", box);
  const found: Record<string, unknown> = {};
  for (const [name, keep] of Object.entries(BOX_FIELDS)) {
    const value = read(box, name, (_, error) => tell(`box.${name}`, error));
    if (value === undefined) continue;
    found[name] = keptOr(value, keep, (it) => tell(`box.${name}`, it));
  }
  return found;
}

// A column that no node of the type has is a mistake
function withColumn(
  box: NodeBox,
  nodes: readonly GraphNode[],
  tell: Tell,
): NodeBox {
  const { noteBy } = box;
  if (noteBy === undefined || nodes.length === 0) return box;
  if (nodes.some((node) => hasColumn(own<Fields>(node), noteBy))) return box;
  tell("box.noteBy", noteBy);
  return { ...box, noteBy: undefined };
}

const isWritten = (value: unknown): value is string | number | bigint =>
  typeof value === "string" ||
  typeof value === "bigint" ||
  Number.isFinite(value);

/** The text of a node's note, from its field of that name or else from its `data` */
function noteIn(node: GraphNode, by: string): string | undefined {
  const given = own<Fields>(node);
  const value = [
    () => given[by],
    () => (given.data as Fields | undefined)?.[by],
  ]
    .map((ask) => quiet(ask))
    .find(isWritten);
  return value === undefined || value === ""
    ? undefined
    : keptText(String(value));
}

/** A node's name with its note after it, as it is read and heard */
export const noted = (name: string, note: string | undefined): string => {
  if (note === undefined) return name;
  return name ? `${name}, ${note}` : note;
};

/**
 * The label and type that the button over a node is called by. A box is called as its entry in the graph as text: with its
 * note, and with its type only where the types tell the nodes apart (`typed`)
 */
export const calledBy =
  (boxes: Pick<ReturnType<typeof boxStyles>, "of" | "note">, typed: boolean) =>
  (node: GraphNode): [label: string, type: string | undefined] => {
    const label = String(node.label ?? "");
    if (!boxes.of(node)) return [label, node.type];
    return [noted(label, boxes.note(node)), typed ? node.type : undefined];
  };

// By the types as the records have them, which are keys (data.ts)
const byType = (nodes: readonly GraphNode[]) => {
  const types = new Map<string, GraphNode[]>();
  for (const node of nodes) {
    const { type } = node;
    if (type === undefined) continue;
    const all = types.get(type) ?? [];
    types.set(type, all);
    all.push(node);
  }
  return types;
};

function typed(
  graphStyle: GraphStyle | undefined,
  { nodes }: GraphData,
  report: Report,
) {
  const found = new Map<string, NodeBox>();
  const styles = read(graphStyle, "nodeTypes", report);
  for (const [key, all] of styles ? byType(nodes) : []) {
    // As the application names it
    const type = String(givenOf(key));
    const tell: Tell = (field, value) =>
      report(`nodeTypes.${written(type)}.${field}`, value, undefined);
    const style = quiet(() =>
      Object.hasOwn(styles!, type) ? styles![type] : undefined,
    );
    const box = checked(
      read(style, "box", (_, error) => tell("box", error)),
      tell,
    );
    if (box) found.set(key, withColumn(box, all, tell));
  }
  return found;
}

/** The boxes of the types that the nodes have, hidden ones too */
export function boxStyles(rules: StyleRules, data: GraphData) {
  const issues: DataIssue[] = [];
  const found = typed(rules.graphStyle, data, (field, value, of) =>
    issues.push({ kind: "unusable-style", field, value, of }),
  );
  const of = ({ type }: Pick<GraphNode, "type">) =>
    type === undefined ? undefined : found.get(type);
  return {
    of,
    issues,
    styleOf: nodeStyler(rules),
    /** Whether a node is a box, hidden as it may be */
    isAny: found.size > 0,
    note: (node: GraphNode) => {
      const by = of(node)?.noteBy;
      return by === undefined ? undefined : noteIn(node, by);
    },
  };
}

export type BoxStyles = ReturnType<typeof boxStyles>;

/** How the graph looks, and which of its nodes are boxes: of those that are hidden too */
export const looksOf = (
  visible: GraphData,
  rules: StyleRules & { readonly all: GraphData },
) => [resolveStyles(visible, rules), boxStyles(rules, rules.all)] as const;
