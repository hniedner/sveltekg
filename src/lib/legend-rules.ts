// The rules by column of a look as the legend lists them.
import { quiet } from "./data.js";
import { written } from "./label-text.js";
import { rulesSaid, type Said } from "./rules.js";
import { looksOf } from "./style.js";
import { EDGE, fieldsOf, NODE } from "./style-fields.js";
import type { EdgeStyle, GraphStyle, NodeStyle } from "./types.ts";

/** Of a node or of an edge. `share`: how large the node is beside the larger one of its scale */
export type Sample =
  | { readonly node: NodeStyle; readonly share?: number }
  | { readonly edge: EdgeStyle };

interface Listed {
  readonly name: string;
  readonly entries: readonly {
    readonly of: Said<never>["of"];
    readonly samples: readonly Sample[];
  }[];
}

const nameOf = (rule: object, by: string): string => {
  const label = quiet(() => (rule as { label?: unknown }).label);
  return written(typeof label === "string" && label.trim() ? label : by);
};

// A smaller one could not be seen
const LEAST = 0.2;

function nodesOf(nodes: readonly NodeStyle[]): Sample[] {
  const largest = Math.max(...nodes.map(({ size }) => size)) || 1;
  return nodes.map((node) => ({
    node,
    share: Math.max(LEAST, node.size / largest),
  }));
}

/** Those of nodes and then those of edges, in their order. One that cannot be used is left out */
export function rulesListed(graphStyle: GraphStyle | undefined): Listed[] {
  const { node, edge } = looksOf(graphStyle);
  const list = <Style extends object>(
    given: () => unknown,
    lowest: Style,
    samplesOf: (looks: readonly Partial<Style>[]) => Sample[],
  ) =>
    rulesSaid(quiet(given), fieldsOf(lowest)).map(({ rule, by, said }) => ({
      name: nameOf(rule, by),
      entries: said.map(({ of, looks }) => ({ of, samples: samplesOf(looks) })),
    }));
  return [
    ...list(
      () => graphStyle?.nodeRules,
      NODE,
      (looks) => nodesOf(looks.map(node)),
    ),
    ...list(
      () => graphStyle?.edgeRules,
      EDGE,
      (looks) => looks.map((look) => ({ edge: edge(look) })),
    ),
  ];
}
