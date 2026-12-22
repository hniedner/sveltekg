import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { Styles } from "./style.ts";

/**
 * Brings the drawing from the data it shows, if any, to `data` with `styles`. For the same data only the styles change.
 * The view stays where the user moved it while a node of the earlier data is left; otherwise this is another graph,
 * and it is shown whole.
 */
export function present(
  drawing: Pick<Drawing, "show" | "restyle" | "fit">,
  shown: GraphData | undefined,
  data: GraphData,
  styles: Styles,
): void {
  if (shown === data) return drawing.restyle(styles);
  const ids = new Set(shown?.nodes.map((node) => node.id));
  drawing.show(data, styles);
  if (!data.nodes.some((node) => ids.has(node.id))) drawing.fit();
}
