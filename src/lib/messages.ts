import { quiet } from "./data.js";
import { seenIn } from "./label-text.js";
import type {
  GraphViewMessages,
  GraphLayoutChooserMessages,
  GraphLegendMessages,
  GraphSearchMessages,
  SomeOf,
} from "./types.ts";

function counts(nodeCount: number, edgeCount: number): string {
  const nodes = nodeCount === 1 ? "node" : "nodes";
  const edges = edgeCount === 1 ? "edge" : "edges";
  return `${nodeCount} ${nodes}, ${edgeCount} ${edges}`;
}

export const DEFAULT_MESSAGES: GraphViewMessages = {
  empty: "No graph to show",
  refused: "This graph cannot be shown.",
  unsupported:
    "This browser cannot draw the graph, which is shown as text below.",
  slow: "This browser draws without a graphics card, so the graph is shown without animation.",
  failed: "The graph could not be drawn.",
  lost: "The browser has stopped this drawing to free memory.",
  arranging: "The graph is being arranged.",
  controls: "View",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Show the whole graph",
  drawing: (label, nodeCount, edgeCount) =>
    `${label}: ${counts(nodeCount, edgeCount)}`,
  keys: "Arrow keys go from node to node. Space is a click on the node, Enter a double click. Plus and minus zoom, 0 shows the whole graph. Shift with an arrow key moves the view.",
  menuKeys: "The menu key, or Shift with F10, opens the node's menu.",
  node: (label, type) =>
    [(seenIn(label) && label.trim()) || "Node without a label", type]
      .filter(Boolean)
      .join(", "),
  overview: "Overview of the graph",
  actions: (label) => `Actions for ${label}`,
  selected: (label) => `${label}, selected`,
  edge: (source, relation, target) =>
    [source, relation, target].filter(Boolean).join(", "),
  asText: (nodeCount, edgeCount) =>
    `Graph as text: ${counts(nodeCount, edgeCount)}`,
  toEnd: "To the end of the text",
  toStart: "To the start of the text",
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
} satisfies GraphLayoutChooserMessages;

export const DEFAULT_LEGEND_MESSAGES: GraphLegendMessages = {
  label: "Legend",
  nodes: "Nodes",
  edges: "Edges",
  blank: "(empty)",
  scale: (from, to) => `from ${from} to ${to}`,
};

const countOf = (one: string) => (shown: number, total: number) =>
  shown < total
    ? `${shown} of ${total} ${one}s shown`
    : `${total} ${total === 1 ? one : `${one}s`} found`;

export const DEFAULT_SEARCH_MESSAGES: GraphSearchMessages = {
  label: "Find a node",
  labelWithEdges: "Find a node or an edge",
  nodes: "Nodes",
  edges: "Edges",
  count: countOf("node"),
  countEdges: countOf("edge"),
  more: (count) => `Show ${count} more`,
  none: "No node found",
  noneWithEdges: "Nothing found",
  exact: "Exact",
  caseSensitive: "Case sensitive",
};

type Call = (...args: unknown[]) => unknown;

const isSaid = (word: unknown): boolean =>
  typeof word === "string" && word.trim() !== "";

// A word of the application's where it can be used, else the package's own. A function may be a method of `words`
function wordOf(own: unknown, given: unknown, words: unknown): unknown {
  if (typeof own === "string") return isSaid(given) ? given : own;
  if (typeof own !== "function" || typeof given !== "function") return own;
  return (...args: unknown[]) => {
    const said = (given as Call).apply(words, args);
    return isSaid(said) ? said : (own as Call)(...args);
  };
}

/**
 * The words of a component with those that the application gives. One that is missing, blank or of another type leaves the
 * component its own, as does a function that answers so: a button is never without its name
 */
export const mergeMessages = <Words extends object>(
  own: Words,
  given: SomeOf<Words> | undefined,
): Words =>
  Object.fromEntries(
    Object.entries(own).map(([key, word]) => [
      key,
      wordOf(
        word,
        quiet(() => given?.[key as keyof Words]),
        given,
      ),
    ]),
  ) as Words;
