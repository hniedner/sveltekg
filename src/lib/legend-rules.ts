// The rules by column of a look as the legend lists them.
import { quiet } from "./data.js";
import { seenIn, written } from "./label-text.js";
import { rulesSaid, type Said } from "./rules.js";
import { looksOf } from "./style.js";
import { EDGE, fieldsOf, NODE } from "./style-fields.js";
import type { EdgeStyle, GraphStyle, NodeBox, NodeStyle } from "./types.ts";

/** Of a node or of an edge. `share`: how large the node is beside the largest one of its rule */
export type Sample =
  | {
      readonly node: NodeStyle;
      readonly share?: number;
      /** Of a type whose nodes are boxes */
      readonly box?: NodeBox | undefined;
    }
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
  return written(typeof label === "string" && seenIn(label) ? label : by);
};

// A smaller one could not be seen
const LEAST = 0.2;

// Beside the largest of its rule
function nodesOf(rule: readonly (readonly NodeStyle[])[]): Sample[][] {
  const largest = rule
    .flat()
    .reduce((most, { size }) => Math.max(most, size), 0);
  return rule.map((nodes) =>
    nodes.map((node) => ({
      node,
      share: Math.max(LEAST, node.size / largest),
    })),
  );
}

/** Those of nodes and then those of edges, in their order. One that cannot be used is left out */
export function rulesListed(graphStyle: GraphStyle | undefined): Listed[] {
  const { node, edge } = looksOf(graphStyle);
  const list = <Style extends object>(
    given: () => unknown,
    lowest: Style,
    samplesOf: (rule: readonly (readonly Partial<Style>[])[]) => Sample[][],
  ) =>
    rulesSaid(quiet(given), fieldsOf(lowest)).map(({ rule, by, said }) => {
      const samples = samplesOf(said.map(({ looks }) => looks));
      return {
        name: nameOf(rule, by),
        entries: said.map(({ of }, index) => ({ of, samples: samples[index] })),
      };
    });
  return [
    ...list(
      () => graphStyle?.nodeRules,
      NODE,
      (rule) => nodesOf(rule.map((looks) => looks.map(node))),
    ),
    ...list(
      () => graphStyle?.edgeRules,
      EDGE,
      (rule) =>
        rule.map((looks) => looks.map((look) => ({ edge: edge(look) }))),
    ),
  ];
}
