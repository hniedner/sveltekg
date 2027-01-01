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

// From so many letters on Node knows a text by its length alone until it has compared it whole. Thousands of them that begin
// alike hold a server up for many seconds, also where they are only looked up, in a Map, a Set or an object
const TOO_LONG = 16_384;
/** Not so for what is no text */
export const isShort = (one: unknown): boolean =>
  typeof one !== "string" || one.length < TOO_LONG;

// Before the letter of a kind, which stands before what is no text
const MARK = "\u0000";
type Kind = readonly [letter: string, back: (text: string) => unknown];
const TEXT: Kind = ["t", (text) => text];
const KINDS: Readonly<Record<string, Kind>> = {
  number: ["n", Number],
  bigint: ["b", BigInt],
  boolean: ["o", (text) => text === "true"],
};
const BACK = new Map(
  [TEXT, ...Object.values(KINDS)].map(([letter, back]) => [letter, back]),
);
// A text of digits is a number to an engine too. None is as long as this
const LIKE_A_NUMBER = /^\d{1,20}$/;

const kindOf = (one: unknown): Kind | undefined =>
  typeof one === "string" ? TEXT : KINDS[typeof one];
const isPlain = (one: unknown): boolean =>
  typeof one === "string" && one[0] !== MARK && !LIKE_A_NUMBER.test(one);

/**
 * What an id, a type or another name from outside is known by in the package: all that is looked up in a Map or a Set, or
 * put into one, comes from here. An engine finds a number by a rule that anybody can reckon with, and thousands that are
 * chosen for it hold a page or a server up for seconds, but not as such texts (measured in Node 26). So each kind there is becomes a
 * text, and stays another than the same as a text: 1 is not "1". An object is known as itself. Undefined for what is too
 * long, and for any other kind
 */
export function keyOf<One>(one: One): One | undefined {
  const kind = kindOf(one);
  if (!kind) return typeof one === "object" ? one : undefined;
  const key = isPlain(one) ? one : `${MARK}${kind[0]}${String(one)}`;
  return isShort(key) ? (key as One) : undefined;
}

/**
 * What the application has given for it: to be shown, handed out, or looked up in what is the application's. For what
 * `keyOf` has made: a text from outside may look like a key. What can be none, as a text too long for one, is given back
 */
export function givenOf<Key>(key: Key): Key {
  if (typeof key !== "string" || key[0] !== MARK) return key;
  const given = quiet(() => BACK.get(key[1])?.(key.slice(2)));
  return keyOf(given) === key ? (given as Key) : key;
}

/** The same for what cannot be refused: itself where there is no key for it */
export const knownAs = <One>(one: One): One => keyOf(one) ?? one;

/** A list of the application's as `listOf`, of ids or types, by their keys: what is too long for one is left out */
export const keysIn = (
  given: Iterable<string> | null | undefined,
): string[] | undefined =>
  listOf(given)
    ?.filter((one) => one === undefined || keyOf(one) !== undefined)
    .map(knownAs);

// A list in a list may be so deep that making a text of it fails, or fails only where it is asked for from further down
const isNested = (value: unknown): boolean =>
  Array.isArray(value) && value.some(Array.isArray);

// Unchecked data may hold an object of which no text can be made: it throws
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (isNested(value)) throw new TypeError("A list in a list is no text.");
  return [value].join();
}

/** A word of the application's as a text; undefined for nothing, and where none can be made of it */
export const textIn = (value: unknown): string | undefined =>
  isNothing(value) ? undefined : quiet(() => textOf(value));

/** Numbers for texts, the same for the same one: a key made of a long text would be as long again at each of its records */
export class Numbers {
  readonly #all = new Map<unknown, number>();

  of(text: unknown): number {
    const key = knownAs(text);
    const number = this.#all.get(key) ?? this.#all.size;
    this.#all.set(key, number);
    return number;
  }
}

/**
 * Tells edges from others: by their ends with a type, which is a key, and a label, which is the text itself. An id tells
 * lines apart, and finds in a search, and nothing for a layout. `isTyped`: as all but the lines do, which are the same for
 * the types 1 and "1", as the words for them are
 */
export function edgeKeys(
  isTyped = false,
): (edge: GraphEdge, type?: string, label?: string, id?: string) => string {
  const numbers = new Numbers();
  const typeIn = (type: string) => (isTyped ? type : `${givenOf(type)}`);
  return ({ source, target }, type, label, id) =>
    // null is no type
    [source, target, isNothing(type) ? undefined : typeIn(type), label, id]
      .map((text) => numbers.of(text))
      .join(" ");
}

/** Tells for each edge in turn whether the same one has come before: real data often have an edge several times */
export function repeats(): (edge: GraphEdge) => boolean {
  const seen = new Set<string>();
  const keyOf = edgeKeys();
  return (edge) => {
    const key = keyOf(edge, edge.type, edge.label, edge.id);
    const isSeen = seen.has(key);
    seen.add(key);
    return isSeen;
  };
}

// Those whose id another line had: the same edge once more is that line, and no other
function idTaken(): (edge: GraphEdge) => boolean {
  const isRepeated = repeats();
  const ids = new Set<string>();
  return (edge) => {
    if (edge.id === undefined || isRepeated(edge)) return false;
    const isTaken = ids.has(edge.id);
    ids.add(edge.id);
    return isTaken;
  };
}

const isId = (id: unknown): id is string =>
  typeof id === "string" || typeof id === "number";

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;

type TextOf = typeof textOf;

/** The text or key itself. Without one the record is refused, and not cut: two that differ further on would be one */
export function there(text: string | undefined): string {
  if (text === undefined) throw new TypeError("It has no text or key.");
  return text;
}

// Each object is made a text of once, or found to have none: a long list may be what thousands of records have, and a text of it their own
export function textsOnce(): TextOf {
  const made = new Map<unknown, string | undefined>();
  return (value) => {
    if (!isObject(value)) return textOf(value);
    if (!made.has(value)) made.set(value, textIn(value));
    return there(made.get(value));
  };
}

const labelOf = (label: unknown, textOf: TextOf) =>
  isNothing(label) ? undefined : textOf(label);

/**
 * What a type is known by, whole: an object by its text, and null as null, for an application may have a style and words for
 * it. Undefined for what can be none
 */
export const typeKeyOf = (
  type: unknown,
  textOf: typeof textIn,
): string | undefined =>
  keyOf(isObject(type) ? textOf(type) : (type as string));

const typeOf = (type: unknown, textOf: TextOf): string | undefined =>
  type === undefined ? undefined : there(typeKeyOf(type, textOf));

const nodeOf = (
  { id, label, type }: Fields,
  textOf: TextOf,
): GraphNode | undefined =>
  isId(id)
    ? {
        id: there(keyOf(id)),
        label: kept(labelOf(label, textOf) ?? ""),
        type: typeOf(type, textOf),
      }
    : undefined;

// Of an edge; what cannot be one counts as none
const edgeIdOf = (id: unknown): string | undefined =>
  isId(id) ? keyOf(id) : undefined;

// What is no id is that of no node
function edgeOf(
  { source, target, label, type, id }: Fields,
  textOf: TextOf,
  unusableId: (edge: GraphEdge) => void,
): GraphEdge {
  // It throws where no text can be made of an end: then the record is no edge at all
  textOf(source);
  textOf(target);
  // `false` is none, as of its type
  const text = labelOf(label === false ? undefined : label, textOf);
  const edge = {
    source: knownAs(source as string),
    target: knownAs(target as string),
    // Whole: it tells an edge from others
    label: isShort(text) ? text : there(undefined),
    type: typeOf(type, textOf),
    id: edgeIdOf(id),
  };
  if (edge.id === undefined && !isNothing(id)) unusableId(edge);
  return edge;
}

/**
 * Records of the application's objects: each field is read here, once, and never again, for a field may be a function that
 * answers otherwise the next time, or throws. `unusable` hears of what is none
 */
function recordsOf<Made extends object>(
  given: Iterable<unknown> | null | undefined,
  read: (fields: Fields, textOf: TextOf) => Made | undefined,
  unusable: (one: unknown) => void,
): Made[] {
  const texts = textsOnce();
  const recordOf = (one: unknown): Made | [] => {
    const made = isObject(one) ? quiet(() => read(one, texts)) : undefined;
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
  const all = recordsOf(
    edges,
    (fields, textOf) =>
      edgeOf(fields, textOf, (edge) =>
        issues.push({ kind: "unusable-edge-id", edge }),
      ),
    (one) => issues.push({ kind: "unusable-edge", edge: one }),
  );
  const isThere = (id: string) => isShort(id) && byId.has(id);
  const usable = all.filter((edge) => {
    if (isThere(edge.source) && isThere(edge.target)) return true;
    issues.push({ kind: "dangling-edge", edge });
    return false;
  });
  for (const edge of usable.filter(idTaken()))
    issues.push({ kind: "duplicate-edge-id", edge });
  return { nodes: [...byId.values()], edges: usable, issues };
}
