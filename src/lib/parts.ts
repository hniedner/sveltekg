import type { BoxStyles } from "./box/styles.ts";
import type { Styles } from "./style.ts";
import type { EdgeStyle } from "./types.ts";

interface Looks {
  readonly styles: Pick<Styles, "edges">;
  readonly boxes: Pick<BoxStyles, "isAny">;
}

/**
 * Whether a line may look different in parts: one that is dashed or dotted, and among boxes any where another one has
 * another colour, as lines have pieces in common there (shared-lines.ts)
 */
export function hasParts({ styles: { edges }, boxes }: Looks): boolean {
  const colorOf = ({ color }: EdgeStyle) => JSON.stringify(color);
  const isOther = (edge: EdgeStyle) =>
    boxes.isAny && colorOf(edge) !== colorOf(edges[0]);
  return edges.some((edge) => edge.line !== "solid" || isOther(edge));
}
