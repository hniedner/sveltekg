import type { GraphData } from "./data.ts";
import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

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
): GraphData {
  const nodes = data.nodes.filter((node) => said(showNode(node)));
  const ids = new Set(nodes.map(({ id }) => id));
  const edges = data.edges.filter(
    (edge) =>
      ids.has(edge.source) && ids.has(edge.target) && said(showEdge(edge)),
  );
  const hidden =
    data.nodes.length - nodes.length + data.edges.length - edges.length;
  return hidden === 0 ? data : { nodes, edges };
}

/** What is shown of the data */
export interface Visible extends GraphData {
  /** It is not known what is to be hidden, so nothing is shown */
  readonly failed?: DataIssue;
}

/**
 * The data without what the application hides, and without the edges of a hidden node; the same object if nothing is. Where
 * one of the two fails, for one node or edge, nothing is shown: what it is about to hide must not be
 */
export function visibleData(
  data: GraphData,
  showNode?: Shows<GraphNode>,
  showEdge?: Shows<GraphEdge>,
): Visible {
  try {
    return filtered(data, showNode ?? always, showEdge ?? always);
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
