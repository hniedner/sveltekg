import type { GraphMessages } from "./types.ts";

function counts(nodeCount: number, edgeCount: number): string {
  const nodes = nodeCount === 1 ? "node" : "nodes";
  const edges = edgeCount === 1 ? "edge" : "edges";
  return `${nodeCount} ${nodes}, ${edgeCount} ${edges}`;
}

export const DEFAULT_MESSAGES: GraphMessages = {
  empty: "No graph to show",
  unsupported: "This browser cannot draw the graph: WebGL2 is not available.",
  failed: "The graph could not be drawn.",
  lost: "The browser has stopped this drawing to free memory.",
  arranging: "The graph is being arranged.",
  controls: "View",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  showWhole: "Show the whole graph",
  drawing: (label, nodeCount, edgeCount) =>
    `${label}: ${counts(nodeCount, edgeCount)}`,
  asText: (nodeCount, edgeCount) =>
    `Graph as text: ${counts(nodeCount, edgeCount)}`,
};
