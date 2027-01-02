import type { BoxStyles } from "./box/styles.ts";
import type { Styles } from "./style.ts";
import { channelsOf } from "./colours.js";
import type { EdgeStyle, GraphColor } from "./types.ts";

interface Looks {
  readonly styles: Pick<Styles, "edges" | "given">;
  readonly boxes: Pick<BoxStyles, "isAny">;
}

/** By what a line is told from others on it: the colour that the application gives it, however it is written, and its dashes */
export function lookIn(
  color: GraphColor | undefined,
  line: EdgeStyle["line"],
): string {
  if (typeof color === "object")
    return `${lookIn(color.light, line)} ${lookIn(color.dark, line)}`;
  const [red, green, blue, alpha = 1] = channelsOf(color ?? "");
  return `${[red, green, blue, alpha].join(" ")} ${line}`;
}

/**
 * Whether a line may look different in parts: one that is dashed or dotted, and among boxes any where another one looks
 * different, as lines have pieces in common there (shared-lines.ts)
 */
export function hasParts({
  styles: { edges, given },
  boxes: { isAny },
}: Looks): boolean {
  if (edges.some(({ line }) => line !== "solid")) return true;
  const looks = isAny ? given.map(({ color }) => lookIn(color, "solid")) : [];
  return new Set(looks).size > 1;
}
