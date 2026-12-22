import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { Arrangement } from "./layout/positions.ts";
import type { Styles } from "./style.ts";

/** What a drawing shows */
export interface Shown {
  readonly data: GraphData;
  readonly positions: Arrangement["positions"];
}

/**
 * Brings the drawing from what it shows, if anything, to `data` as it is arranged and styled. Where neither the data
 * nor a place has changed, only the styles do.
 */
export function present(
  drawing: Pick<Drawing, "show" | "restyle" | "fit">,
  shown: Shown | undefined,
  data: GraphData,
  { positions, fit }: Arrangement,
  styles: Styles,
): Shown {
  if (shown?.data === data && shown.positions === positions)
    drawing.restyle(styles);
  else drawing.show(data, styles, positions);
  if (fit) drawing.fit();
  return { data, positions };
}
