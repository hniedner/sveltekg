// The words for the types of nodes and edges.
import { givenOf, Numbers, quiet, type GraphData } from "./data.js";
import { written } from "./label-text.js";
import { DEFAULT_MESSAGES, mergeMessages } from "./messages.js";
import type { GraphTypeLabels, GraphViewMessages, SomeOf } from "./types.ts";

const NONE: Readonly<Record<string, string>> = {};

// They are asked for at each edge: to make a text of a long list each time would take long
const isWord = (word: unknown) =>
  typeof word === "string" || typeof word === "number";

type Words = Readonly<Record<string, string>> | undefined;

// A type may be named as something every object has
function wordsOf(of: NonNullable<Words>, type: string): string {
  const word = quiet(() => (Object.hasOwn(of, type) ? of[type] : ""));
  return isWord(word) ? written(word) : "";
}

/** Each on its own, for one of them may not be read */
export const typeLabelsOf = (
  given: GraphTypeLabels | null | undefined,
): GraphTypeLabels => ({
  node: quiet(() => given?.node),
  edge: quiet(() => given?.edge),
});

/** What stands for a type: the type itself where there are no words for it, and nothing for none */
export const nameOfType = <Type extends string | undefined>(
  of: Words,
  type: Type,
): string | Type =>
  type === undefined
    ? type
    : wordsOf(of ?? NONE, givenOf(type)) || givenOf(type);

/** The same as it is written, at each node or edge of the type: no more of it than of a name at the other end of an edge */
export const textOfType = <Type extends string | undefined>(
  of: Words,
  type: Type,
): string | Type => {
  const name = nameOfType(of, type);
  return name ? written(name) : name;
};

/**
 * What tells the entries of a list apart, by its types, ids or labels: each its own through any order of the list, also
 * when one is listed twice, or two read the same as 1 and "1". One function for a list, which knows them again
 */
export function listKeys(): (names: readonly string[]) => string[] {
  const numbers = new Numbers();
  return (names) => {
    const counts = new Map<number, number>();
    return names.map((name) => {
      const number = numbers.of(name);
      const count = counts.get(number) ?? 0;
      counts.set(number, count + 1);
      return `${count} ${number}`;
    });
  };
}

/** How many times each of these is in the list */
export function timesIn(names: readonly string[]): number[] {
  const numbers = new Numbers();
  const each = names.map((name) => numbers.of(name));
  const times: number[] = [];
  for (const number of each) times[number] = (times[number] ?? 0) + 1;
  return each.map((number) => times[number]);
}

/**
 * The words of `GraphView`: the application's over its own, and a node's name with the words for its type. A relation stands
 * at both ends of each of its edges, so no more of it than of a name there
 */
export function viewWords(
  given: SomeOf<GraphViewMessages> | undefined,
  labels: GraphTypeLabels | undefined,
): GraphViewMessages {
  const words = mergeMessages(DEFAULT_MESSAGES, given);
  const { node: types } = typeLabelsOf(labels);
  return {
    ...words,
    leaving: (relation) => words.leaving(relation && written(relation)),
    arriving: (relation) => words.arriving(relation && written(relation)),
    node: (label, type) => words.node(label, textOfType(types, type)),
  };
}

/** Whether the types tell the nodes apart: one that all have, or none, tells nothing */
export const areTyped = ({ nodes }: GraphData): boolean =>
  nodes.some(({ type }) => type !== nodes[0].type);
