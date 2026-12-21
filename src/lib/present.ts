import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { GraphNode } from "./types.ts";

/**
 * Shows new data and returns its nodes, to be passed as `before` with the next. The view stays where the user moved
 * it while a node of the earlier data is left; otherwise this is another graph, and it is shown whole.
 */
export function present(
  drawing: Pick<Drawing, "show" | "fit">,
  before: readonly GraphNode[],
  data: GraphData,
): readonly GraphNode[] {
  const ids = new Set(before.map((node) => node.id));
  drawing.show(data);
  if (!data.nodes.some((node) => ids.has(node.id))) drawing.fit();
  return data.nodes;
}
