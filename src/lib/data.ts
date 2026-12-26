import { kept } from "./label-text.js";
import { ownedBy } from "./own.js";
import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

export interface GraphData {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

/** What `ask` answers, or undefined where it throws: data that nobody has checked may be made so */
export function quiet<Answer>(ask: () => Answer): Answer | undefined {
  try {
    return ask();
  } catch {
    return undefined;
  }
}

const isNothing = (value: unknown) => value === undefined || value === null;

/**
 * What of the application's is to be a list, read once: undefined for what is none, as the answer of a server that says
 * what went wrong. A text is none either
 */
export const listOf = <Item>(
  given: Iterable<Item> | null | undefined,
): Item[] | undefined =>
  typeof given === "string" || !given ? undefined : quiet(() => [...given]);

// A list in a list may be so deep that making a text of it fails, or fails only where it is asked for from further down
const isNested = (value: unknown): boolean =>
  Array.isArray(value) && value.some(Array.isArray);

// Unchecked data may hold an object of which no text can be made: it throws
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (isNested(value)) throw new TypeError("A list in a list is no text.");
  return [value].join();
}

export const isTextual = (value: unknown): boolean =>
  quiet(() => textOf(value)) !== undefined;

/** Numbers for texts, the same for the same one: a key made of a long text would be as long again at each of its records */
export class Numbers {
  readonly #all = new Map<unknown, number>();

  of(text: unknown): number {
    const number = this.#all.get(text) ?? this.#all.size;
    this.#all.set(text, number);
    return number;
  }
}

/** Tells edges from others: by their ends with a label or types */
export function edgeKeys(): (
  edge: GraphEdge,
  ...texts: readonly (string | undefined)[]
) => string {
  const numbers = new Numbers();
  return ({ source, target }, ...texts) =>
    [source, target, ...texts].map((text) => numbers.of(text)).join(" ");
}

const isId = (id: unknown): id is string =>
  typeof id === "string" || typeof id === "number";

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;

// As much of it as is ever read. None for nothing
const labelOf = (label: unknown) =>
  isNothing(label) ? undefined : kept(textOf(label));

// Whole, for it is looked up. A number stays one, as in the options that name types
const typeOf = (type: unknown) =>
  isNothing(type) ? undefined : isId(type) ? type : textOf(type);

const nodeOf = ({ id, label, type }: Fields): GraphNode | undefined =>
  isId(id)
    ? { id, label: labelOf(label) ?? "", type: typeOf(type) }
    : undefined;

// What is no id is that of no node
function edgeOf({ source, target, label, type }: Fields): GraphEdge {
  [source, target].forEach(textOf);
  return {
    source: source as string,
    target: target as string,
    label: labelOf(label),
    type: typeOf(type),
  };
}

/**
 * Records of the application's objects: each field is read here, once, and never again, for a field may be a function that
 * answers otherwise the next time, or throws. `unusable` hears of what is none
 */
function recordsOf<Made extends object>(
  given: Iterable<unknown> | null | undefined,
  read: (fields: Fields) => Made | undefined,
  unusable: (one: unknown) => void,
): Made[] {
  const recordOf = (one: unknown): Made | [] => {
    const made = isObject(one) ? quiet(() => read(one)) : undefined;
    if (made) return ownedBy(made, one as object);
    unusable(one);
    return [];
  };
  const all = listOf(given);
  if (!all && !isNothing(given)) unusable(given);
  return (all ?? []).flatMap(recordOf);
}

/**
 * What of the application's data is a graph: the first of several nodes with one id, and the edges that have both
 * their nodes, but for records that are none. The drawing, its text and the counts in its names all read this. The rest is
 * in `issues`. What is not there yet is no data.
 */
export function usableData(
  nodes: readonly GraphNode[] | null | undefined,
  edges: readonly GraphEdge[] | null | undefined,
): GraphData & { readonly issues: readonly DataIssue[] } {
  const byId = new Map<string, GraphNode>();
  const issues: DataIssue[] = [];
  for (const node of recordsOf(nodes, nodeOf, (one) =>
    issues.push({ kind: "unusable-node", node: one }),
  ))
    if (byId.has(node.id)) issues.push({ kind: "duplicate-node", node });
    else byId.set(node.id, node);
  const all = recordsOf(edges, edgeOf, (one) =>
    issues.push({ kind: "unusable-edge", edge: one }),
  );
  const usable = all.filter((edge) => {
    if (byId.has(edge.source) && byId.has(edge.target)) return true;
    issues.push({ kind: "dangling-edge", edge });
    return false;
  });
  return { nodes: [...byId.values()], edges: usable, issues };
}
