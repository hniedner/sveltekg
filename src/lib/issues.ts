import { DEV } from "esm-env";
import { untrack } from "svelte";
import { givenOf, keyOf, quiet, type GraphData } from "./data.js";
import { written } from "./label-text.js";
import { own } from "./own.js";
import type { DataIssue } from "./types.ts";

// What an issue without a node or edge is about. The graph's style is no such object: an application may build it anew
// for each change, with the same fault in it
const GRAPH = {};
const FAILURE = {};

const isWord = (value: unknown) =>
  typeof value === "string" || typeof value === "number";
// A text stands in quotes and a number does not: 1 and "1" are two ids. An object from unchecked data may have no text form
const inWords = (value: unknown) => {
  if (!isWord(value)) return `of the type ${typeof value}`;
  const text = written(value as string);
  return typeof value === "string" ? `"${text}"` : text;
};

// Its sides tell one pair of colours from another
const sideIn = (side: unknown) =>
  side === undefined ? "nothing" : inWords(side);
const inPair = (value: unknown) =>
  quiet(() => {
    const { light, dark } = value as Record<string, unknown>;
    return light === undefined && dark === undefined
      ? undefined
      : `the pair of light ${sideIn(light)} and dark ${sideIn(dark)}`;
  });

// It is whole in the issue. An end of an edge may be a long list that thousands of edges have: no text is made of that
const idOf = (id: unknown) => {
  const given = givenOf(id);
  return isWord(given) ? inWords(given) : `something ${inWords(given)}`;
};

const reasonOf = (error: unknown) =>
  error instanceof Error ? error.message : "it threw no error";

type Told = [about: object, fault: string];
type Kind = DataIssue["kind"];

// What an issue is about, and in words what is wrong with it: together they tell one issue from another
const PARTS: {
  [K in Kind]: (issue: Extract<DataIssue, { kind: K }>) => Told;
} = {
  "unusable-node": ({ node }) => [
    Object(node) === node ? (node as object) : GRAPH,
    "a node has no id that is a text or a number, a field of which no text can be made, or an id or type of 16,384 letters or more, or `nodes` is no list",
  ],
  "unusable-edge": ({ edge }) => [
    Object(edge) === edge ? (edge as object) : GRAPH,
    "an edge is no object, or has a field of which no text can be made, or a type or label of 16,384 letters or more, or `edges` is no list",
  ],
  "unusable-edge-id": ({ edge }) => [
    edge,
    "an edge's id is no text or number, or has 16,384 letters or more, and counts as none",
  ],
  "duplicate-edge-id": ({ edge }) => [
    edge,
    `the edge id ${idOf(edge.id)} is taken`,
  ],
  "duplicate-node": ({ node }) => [
    node,
    `the node id ${idOf(node.id)} is taken`,
  ],
  "dangling-edge": ({ edge }) => [
    edge,
    `the edge from ${idOf(edge.source)} to ${idOf(edge.target)} lacks a node`,
  ],
  "unplaced-node": ({ node }) => [
    node,
    `the layout gave the node ${idOf(node.id)} no usable place`,
  ],
  "failed-layout": ({ error }) => [
    // A function may throw anything
    error instanceof Object ? error : FAILURE,
    "the application's layout failed: force stands in for it, or the last picture where force cannot be loaded",
  ],
  "failed-filter": ({ error }) => [
    FAILURE,
    `hidden, showNode or showEdge failed, so nothing of the graph is shown: ${reasonOf(error)}`,
  ],
  "failed-style": ({ of }) => [
    of,
    "the application's style function failed for it, and the next lower style stands in",
  ],
  "unusable-style": ({ of, field, value }) => [
    of ?? GRAPH,
    value instanceof Error
      ? `the style's ${field} cannot be read: ${written(value.message)}`
      : `the style's ${field} cannot be ${inPair(value) ?? inWords(value)}`,
  ],
};

const parts = (issue: DataIssue): Told =>
  (PARTS[issue.kind] as (issue: DataIssue) => Told)(issue);

/** The issues of `now` that are not in `before`, each once */
export function unheard(
  before: readonly DataIssue[],
  now: readonly DataIssue[],
): DataIssue[] {
  const heard = new Map<object, Set<string>>();
  const isAdded = (issue: DataIssue) => {
    const [about, fault] = parts(issue);
    // An object may be listed several times
    const of = own<object>(about);
    const faults = heard.get(of) ?? new Set();
    heard.set(of, faults);
    if (faults.has(fault)) return false;
    faults.add(fault);
    return true;
  };
  before.forEach(isAdded);
  return now.filter(isAdded);
}

// With the application's own node or edge
const forApplication = (issue: DataIssue): DataIssue =>
  Object.fromEntries(
    Object.entries(issue).map(([field, value]) => [field, own(value)]),
  ) as unknown as DataIssue;

type Nodes = GraphData["nodes"];
type IdsByText = ReadonlyMap<string, string | undefined>;
// Made once for the same nodes: thousands of edges may lack one
const BY_TEXT = new WeakMap<Nodes, IdsByText>();

// The ids of the nodes by their texts. Where both 1 and "1" are there, no edge lacks either
function byText(nodes: Nodes): IdsByText {
  const known = BY_TEXT.get(nodes);
  if (known) return known;
  const ids = new Map<string, string | undefined>();
  for (const { id } of nodes) {
    const text = keyOf(String(givenOf(id)));
    if (text !== undefined) ids.set(text, ids.has(text) ? undefined : id);
  }
  BY_TEXT.set(nodes, ids);
  return ids;
}

// The number for a text, or the text for a number, where a node has that and none has the id itself
function otherForm(id: string, nodes: Nodes): string | undefined {
  const given = givenOf(id);
  const text = isWord(given) ? keyOf(String(given)) : undefined;
  const found = text === undefined ? undefined : byText(nodes).get(text);
  return found === id ? undefined : found;
}

// An edge whose ends seem to be there. One end is enough to see what is wrong
function hintOf(issue: DataIssue, nodes: Nodes): string {
  if (issue.kind !== "dangling-edge") return "";
  for (const id of [issue.edge.source, issue.edge.target]) {
    const other = otherForm(id, nodes);
    if (other !== undefined)
      return ` There is a node with the id ${idOf(other)}, not ${idOf(id)}: a number and a text are two different ids, so write it the same way in the nodes and the edges.`;
  }
  return "";
}

/** What happens to an issue when the application does not listen. `nodes` are those of the data */
export function warn(issue: DataIssue, nodes: Nodes = []): void {
  if (DEV)
    console.warn(
      `SvelteKG: ${parts(issue)[1]}.${hintOf(issue, nodes)}`,
      forApplication(issue),
    );
}

/** Answers with the issues it has not been told of yet for the same data */
export function listener(): (
  data: object,
  now: readonly DataIssue[],
) => DataIssue[] {
  let of: object | undefined;
  let heard: readonly DataIssue[] = [];
  return (data, now) => {
    const fresh = unheard(of === data ? heard : [], now);
    heard = of === data ? [...heard, ...fresh] : fresh;
    of = data;
    return fresh;
  };
}

/**
 * Tells `to`, whoever that is by then, of each issue once for the same data, and warns where nobody listens. Untracked: a
 * handler may read and change the application's state
 */
export function teller(
  to: () => ((issue: DataIssue) => void) | undefined,
): (data: GraphData, now: readonly DataIssue[]) => void {
  const fresh = listener();
  return (data, now) =>
    untrack(() => {
      for (const issue of fresh(data, now)) {
        const hear = to();
        if (hear) hear(forApplication(issue));
        else warn(issue, data.nodes);
      }
    });
}
