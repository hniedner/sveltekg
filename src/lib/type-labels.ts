// The words for the types of nodes and edges.
import type { GraphData } from "./data.ts";
import { DEFAULT_MESSAGES, mergeMessages } from "./messages.js";
import type { GraphTypeLabels, GraphViewMessages, SomeOf } from "./types.ts";

/** What stands for a type: the type itself where there are no words for it, and nothing for none */
export const textOfType = <Type extends string | undefined>(
  of: Readonly<Record<string, string>> | undefined,
  type: Type,
): string | Type =>
  // A type may be named as something every object has
  (type !== undefined && of && Object.hasOwn(of, type) && of[type]) || type;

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
