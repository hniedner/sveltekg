// What of the data is shown: all but what the application hides.
import { givenOf, keyOf, knownAs, textIn, type GraphData } from "./data.js";
import type {
  DataIssue,
  GraphEdge,
  GraphHiddenTypes,
  GraphNode,
} from "./types.ts";

/** By their keys, as the records have them */
interface Hidden {
  readonly node: ReadonlySet<unknown>;
  readonly edge: ReadonlySet<unknown>;
  /** It is not known what is to be hidden, for this reason */
  readonly failed?: { readonly error: unknown };
}

const NO_TYPES: ReadonlySet<unknown> = new Set();
const NOTHING: Hidden = { node: NO_TYPES, edge: NO_TYPES };

const SHAPE = "`hidden` is { node, edge }, each a list of types";
const unclear = (what: string) => new TypeError(`${SHAPE}: ${what}`);

const isMissing = (value: unknown): value is null | undefined =>
  value === undefined || value === null;

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;
// Also that of another window
const isPlain = (value: object) => {
  const made = Object.getPrototypeOf(value) as object | null;
  return made === null || Object.getPrototypeOf(made) === null;
};

const FIELDS: ReadonlySet<unknown> = new Set(["node", "edge"]);

// A promise, a list or a Map would pass for an object that hides nothing, and of a class it is not seen what its fields are
function fieldsOf(given: unknown): GraphHiddenTypes {
  if (!isObject(given) || !isPlain(given))
    throw unclear("this is no plain object");
  if (!Reflect.ownKeys(given).every((name) => FIELDS.has(name)))
    throw unclear("it has a field of another name");
  return given;
}

// No other: a Map has pairs, and what can be gone through only once would hide nothing the next time
const isList = (value: unknown): value is Iterable<unknown> =>
  Array.isArray(value) ||
  Object.prototype.toString.call(value) === "[object Set]";

const NO_TYPE: ReadonlySet<string> = new Set(["function", "symbol", "object"]);

// Undefined for what is none, as an entry of the legend in place of its type. A list is one by its text, as in the data
function typeIn(type: unknown): unknown {
  if (Array.isArray(type)) return textIn(type);
  return type !== null && NO_TYPE.has(typeof type) ? undefined : type;
}

// None for a text that is too long for a type: no record has it
function keysOf(given: unknown): unknown[] {
  // In what is stored, a list has null for nothing
  if (given === undefined || given === null) return [given, undefined];
  const type = typeIn(given);
  if (type === undefined) throw unclear("an entry can be no type");
  const key = keyOf(type);
  return key === undefined ? [] : [key];
}

function typesIn(name: "node" | "edge", given: unknown): ReadonlySet<unknown> {
  if (isMissing(given)) return NO_TYPES;
  if (!isList(given)) throw unclear(`${name} is no list`);
  return new Set([...given].flatMap(keysOf));
}

function hiddenIn(given: unknown): Hidden {
  if (isMissing(given)) return NOTHING;
  try {
    const { node, edge } = fieldsOf(given);
    return { node: typesIn("node", node), edge: typesIn("edge", edge) };
  } catch (error) {
    return { ...NOTHING, failed: { error } };
  }
}

const hasSame = (a: ReadonlySet<unknown>, b: ReadonlySet<unknown>) =>
  a.size === b.size && [...a].every((one) => b.has(one));
const isSame = (a: Hidden, b: Hidden) =>
  !a.failed && !b.failed && hasSame(a.node, b.node) && hasSame(a.edge, b.edge);

/** What `hidden` says by then, and the same object as the last time where that is the same */
export function hiddenTypes(hidden: () => unknown): () => Hidden {
  let last = NOTHING;
  return () => {
    const now = hiddenIn(hidden());
    if (!isSame(last, now)) last = now;
    return last;
  };
}

/**
 * A text hides what has a style by it in the graph's look, whose names are texts: the number too, and by an empty one what
 * has no type
 */
export const hides = (types: ReadonlySet<unknown>, type?: string): boolean =>
  types.has(type) ||
  types.has(knownAs(type === undefined ? "" : String(givenOf(type))));

const always = () => true;

// A promise, the text "false" or the -1 of `indexOf` would pass for true. Nothing at all shows nothing
function said(answer: unknown): boolean {
  if (typeof (answer ?? false) !== "boolean")
    throw new TypeError(
      "showNode and showEdge answer true or false at once, not with a promise, a text, a number or an object. Of a number make Boolean(number)",
    );
  return answer === true;
}

type Shows<Of> = ((of: Of) => boolean) | null | undefined;

function filtered(
  data: GraphData,
  showNode: (node: GraphNode) => boolean,
  showEdge: (edge: GraphEdge) => boolean,
  hidden: Hidden,
): GraphData {
  if (hidden.failed) throw hidden.failed.error;
  const nodes = data.nodes.filter(
    (node) => !hides(hidden.node, node.type) && said(showNode(node)),
  );
  const ids = new Set(nodes.map(({ id }) => id));
  const edges = data.edges.filter(
    (edge) =>
      ids.has(edge.source) &&
      ids.has(edge.target) &&
      !hides(hidden.edge, edge.type) &&
      said(showEdge(edge)),
  );
  const left =
    data.nodes.length - nodes.length + data.edges.length - edges.length;
  return left === 0 ? data : { nodes, edges };
}

/** What is shown of the data */
export interface Visible extends GraphData {
  /** It is not known what is to be hidden, so nothing is shown */
  readonly failed?: DataIssue;
}

/**
 * The data without what the application hides, and without the edges of a hidden node; the same object if nothing is. Where
 * one of the three fails, for one node or edge, nothing is shown: what it is about to hide must not be
 */
export function visibleData(
  data: GraphData,
  showNode?: Shows<GraphNode>,
  showEdge?: Shows<GraphEdge>,
  hidden = NOTHING,
): Visible {
  try {
    return filtered(data, showNode ?? always, showEdge ?? always, hidden);
  } catch (error) {
    return { nodes: [], edges: [], failed: { kind: "failed-filter", error } };
  }
}

/** Why there is nothing of the graph, if so: a hidden one is there all the same */
export const noneOf = (
  data: GraphData,
  { failed }: Visible,
): "refused" | "empty" | false =>
  failed ? "refused" : data.nodes.length === 0 && "empty";

type Issues = readonly DataIssue[];

/** All that is to be told of it */
export const issuesOf = (
  { failed }: Visible,
  ...of: readonly { readonly issues: Issues }[]
): Issues => [failed ?? [], ...of.map(({ issues }) => issues)].flat();
