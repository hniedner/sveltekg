import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { Places } from "./layout/place.ts";
import type { Positions } from "./layout/positions.ts";
import type { Styles } from "./style.ts";
import type { GraphLayout, LayoutOptions } from "./types.ts";

/** What a drawing shows */
export interface Shown {
  readonly data: GraphData;
  readonly positions: Places;
}

/** What it is to show */
export interface View {
  readonly data: GraphData;
  readonly layout: GraphLayout;
  readonly layoutOptions: LayoutOptions;
  readonly styles: Styles;
}

/** What the application asked for: another layout, the graph whole */
export interface Wish {
  readonly anew: boolean;
  readonly whole: boolean;
}

const isShown = (shown: Shown | undefined, now: Shown) =>
  shown?.data === now.data && shown.positions === now.positions;

/** Brings the drawing to `view`. Where neither the data nor a place has changed, only the styles do. */
export function present(
  drawing: Pick<Drawing, "show" | "restyle" | "fit">,
  places: Pick<Positions, "forget" | "update">,
  shown: Shown | undefined,
  { data, layout, layoutOptions, styles }: View,
  { anew, whole }: Wish,
): Shown {
  if (anew) places.forget();
  const { positions, fit } = places.update(data, layout, layoutOptions);
  const now = { data, positions };
  if (isShown(shown, now)) drawing.restyle(styles);
  else drawing.show(data, styles, positions);
  if (fit || whole) drawing.fit();
  return now;
}
