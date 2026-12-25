import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

export interface GraphData {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

// A list in a list may be so deep that making a text of it fails, or fails only where it is asked for from further down
const isNested = (value: unknown): boolean =>
  Array.isArray(value) && value.some(Array.isArray);

/** Unchecked data may hold an object of which no text can be made */
export function isTextual(value: unknown): boolean {
  if (typeof value === "string") return true;
  if (isNested(value)) return false;
  try {
    [value].join();
    return true;
  } catch {
    return false;
  }
}

const isNothing = (value: unknown) => value === undefined || value === null;

/** What tells an edge from others: its ends with a label or types, of which unchecked data may have what JSON knows not */
export const keyOfEdge = (
  { source, target }: GraphEdge,
  ...texts: readonly (string | null | undefined)[]
): string =>
  JSON.stringify([
    source,
    target,
    ...texts.map((text) => (isNothing(text) ? null : String(text))),
  ]);

const isId = (id: unknown): boolean =>
  typeof id === "string" || typeof id === "number";

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;

const there = <Item>(items: readonly Item[] | null | undefined) => items ?? [];

/** Whether it can be drawn, and read as text */
export const isNode = (node: unknown): boolean =>
  isObject(node) && isId(node.id) && [node.label, node.type].every(isTextual);

const isEdge = (edge: unknown): boolean =>
  isObject(edge) &&
  [edge.source, edge.target, edge.label, edge.type].every(isTextual);

/**
 * What of the application's data is a graph: the first of several nodes with one id, and the edges that have both
 * their nodes, but for records that are none. The drawing, its text and the counts in its names all read this. The rest is in `issues`. What is not there yet is no data.
 */
export function usableData(
  nodes: readonly GraphNode[] | null | undefined,
  edges: readonly GraphEdge[] | null | undefined,
): GraphData & { readonly issues: readonly DataIssue[] } {
  const byId = new Map<string, GraphNode>();
  const issues: DataIssue[] = [];
  for (const node of there(nodes))
    if (!isNode(node)) issues.push({ kind: "unusable-node", node });
    else if (byId.has(node.id)) issues.push({ kind: "duplicate-node", node });
    else byId.set(node.id, node);
  const usable = there(edges).filter((edge) => {
    if (!isEdge(edge)) issues.push({ kind: "unusable-edge", edge });
    else if (byId.has(edge.source) && byId.has(edge.target)) return true;
    else issues.push({ kind: "dangling-edge", edge });
    return false;
  });
  return { nodes: [...byId.values()], edges: usable, issues };
}
