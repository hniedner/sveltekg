import type {
  GraphMessages,
  LayoutMessages,
  LegendMessages,
  SearchMessages,
} from "./types.ts";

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
  keys: "Arrow keys go from node to node. Space is a click on the node, Enter a double click. Plus and minus zoom, 0 shows the whole graph. Shift with an arrow key moves the view.",
  node: (label, type) =>
    [label.trim() || "Node without a label", type].filter(Boolean).join(", "),
  asText: (nodeCount, edgeCount) =>
    `Graph as text: ${counts(nodeCount, edgeCount)}`,
  leaving: (relation) => `${relation ?? "to"}:`,
  arriving: (relation) => (relation ? `${relation}, from:` : "from:"),
};

export const DEFAULT_LAYOUT_MESSAGES = {
  label: "Layout",
  names: {
    auto: "Automatic",
    force: "Force",
    hierarchy: "Hierarchy",
    radial: "Radial",
    concentric: "Concentric",
    grid: "Grid",
  },
  automatic: (name, auto) => `${auto} (${name})`,
} satisfies LayoutMessages;

export const DEFAULT_LEGEND_MESSAGES: LegendMessages = {
  label: "Legend",
  nodes: "Nodes",
  edges: "Edges",
};

export const DEFAULT_SEARCH_MESSAGES: SearchMessages = {
  label: "Find a node",
  count: (shown, total) =>
    shown < total
      ? `${shown} of ${total} nodes shown`
      : `${total} ${total === 1 ? "node" : "nodes"} found`,
  none: "No node found",
};
