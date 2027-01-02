// Whether what a look says of boxes can be used. What cannot is left out and told, and the default is used.
import type { GraphData } from "../data.ts";
import type { Fields } from "../style-fields.ts";
import type { DataIssue, GraphNode, GraphStyle, NodeBox } from "../types.ts";
import type { Checks } from "./tools.ts";

/** Whether a field of a box can take a value */
export const boxFields = ({
  kept,
}: Pick<Checks, "kept">): Readonly<
  Record<keyof NodeBox, (value: unknown) => unknown>
> => ({
  maxWidth: (value) =>
    typeof value === "number" && value >= 40 && value <= 400
      ? value
      : undefined,
  maxLines: (value) =>
    Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 50
      ? value
      : undefined,
  noteBy: (value) =>
    typeof value === "string" && value !== "" ? value : undefined,
  textColor: (value) => kept("color", value),
});

type Tell = (field: string, value: unknown) => void;

// Each field once
function checked(
  checks: Checks,
  box: unknown,
  tell: Tell,
): NodeBox | undefined {
  const { isNamed, keptOr, read } = checks;
  if (box === undefined) return undefined;
  if (!isNamed(box)) return void tell("box", box);
  const found: Record<string, unknown> = {};
  for (const [name, keep] of Object.entries(boxFields(checks))) {
    const value = read(box, name, (_, error) => tell(`box.${name}`, error));
    if (value === undefined) continue;
    found[name] = keptOr(value, keep, (it) => tell(`box.${name}`, it));
  }
  return found;
}

// A column that no node of the type has is a mistake
function withColumn(
  { hasColumn, own }: Checks,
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

// The look of a node without a type is that of the empty one (style.ts)
const typeOf = ({ type = "" }: Pick<GraphNode, "type">): string => type;

// By the types as the records have them, which are keys (data.ts)
const byType = (nodes: readonly GraphNode[]) => {
  const types = new Map<string, GraphNode[]>();
  for (const node of nodes) {
    const type = typeOf(node);
    const all = types.get(type) ?? [];
    types.set(type, all);
    all.push(node);
  }
  return types;
};

/** The boxes of the types that the nodes have, as far as they can be used, and what of them cannot */
export function checkedBoxes(
  checks: Checks,
  graphStyle: GraphStyle | undefined,
  { nodes }: GraphData,
) {
  const { givenOf, quiet, read, writeText } = checks;
  const found = new Map<string, NodeBox>();
  const issues: DataIssue[] = [];
  const styles = quiet(() => graphStyle?.nodeTypes);
  for (const [key, all] of styles ? byType(nodes) : []) {
    // As the application names it
    const type = String(givenOf(key));
    const tell: Tell = (field, value) =>
      issues.push({
        kind: "unusable-style",
        field: `nodeTypes.${writeText(type)}.${field}`,
        value,
        of: undefined,
      });
    const style = quiet(() =>
      Object.hasOwn(styles!, type) ? styles![type] : undefined,
    );
    const box = checked(
      checks,
      read(style, "box", (_, error) => tell("box", error)),
      tell,
    );
    if (box) found.set(key, withColumn(checks, box, all, tell));
  }
  const of = (node: Pick<GraphNode, "type">) => found.get(typeOf(node));
  return { of, issues };
}
