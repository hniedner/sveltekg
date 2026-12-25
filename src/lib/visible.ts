import type { GraphData } from "./data.ts";
import type { GraphEdge, GraphNode } from "./types.ts";

const always = () => true;

// A promise, the text "false" or the -1 of `indexOf` would pass for true. Nothing at all shows nothing
function said(answer: unknown): boolean {
  if (typeof (answer ?? false) !== "boolean")
    throw new TypeError(
      "SvelteKG: showNode and showEdge answer true or false at once, not with a promise, a text, a number or an object.",
    );
  return answer === true;
}

/** The data without what the application hides, and without the edges of a hidden node; the same object if nothing is */
export function visibleData(
  data: GraphData,
  showNode: (node: GraphNode) => boolean = always,
  showEdge: (edge: GraphEdge) => boolean = always,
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
