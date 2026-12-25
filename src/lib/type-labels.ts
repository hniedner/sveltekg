// The words for the types of nodes and edges.
import { isTextual, type GraphData } from "./data.js";
import { written } from "./label-text.js";
import { DEFAULT_MESSAGES, mergeMessages } from "./messages.js";
import type { GraphTypeLabels, GraphViewMessages, SomeOf } from "./types.ts";

const NONE: Readonly<Record<string, string>> = {};

// A type may be named as something every object has
const wordsOf = (of: Readonly<Record<string, string>>, type: string): string =>
  Object.hasOwn(of, type) && isTextual(of[type]) ? written(of[type]) : "";

/**
 * What stands for a type: the type itself where there are no words for it, and nothing for none. The words are written at
 * each node or edge of the type, so no more of them than of a label
 */
export function textOfType<Type extends string | undefined>(
  of: Readonly<Record<string, string>> | undefined,
  type: Type,
): string | Type {
  return type === undefined ? type : wordsOf(of ?? NONE, type) || type;
}

/**
 * What tells the entries of a list of types apart: each its own through any order of the list, also when a type is listed
 * twice, or two read the same as 1 and "1"
 */
export function keysOf(types: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return types.map((type) => {
    const text = String(type);
    const count = counts.get(text) ?? 0;
    counts.set(text, count + 1);
    return `${count} ${text}`;
  });
}

/** The words of `GraphView`: the application's over its own, and a node's name with the words for its type */
export function viewWords(
  given: SomeOf<GraphViewMessages> | undefined,
  labels: GraphTypeLabels | undefined,
): GraphViewMessages {
  const words = mergeMessages(DEFAULT_MESSAGES, given);
  return {
    ...words,
    node: (label, type) => words.node(label, textOfType(labels?.node, type)),
  };
}

/** Whether the types tell the nodes apart: one that all have, or none, tells nothing */
export const areTyped = ({ nodes }: GraphData): boolean =>
  nodes.some(({ type }) => type !== nodes[0].type);
