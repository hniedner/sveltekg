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
  /** All the data, which has the places */
  readonly data: GraphData;
  /** What of it is not hidden, which the styles are for */
  readonly visible: GraphData;
  readonly layout: GraphLayout;
  readonly layoutOptions: LayoutOptions;
  readonly styles: Styles;
}

/** What the application asked for */
export interface Wish {
  /** Another layout */
  readonly anew: boolean;
  /** The graph whole */
  readonly whole: boolean;
  /** The view at the node with this id */
  readonly to?: string | undefined;
  /** Without a glide */
  readonly still: boolean;
}

function flyTo(
  drawing: Pick<Drawing, "jumpTo" | "glideTo">,
  { nodes }: GraphData,
  { to, still }: Wish,
): void {
  const index = nodes.findIndex(({ id }) => id === to);
  if (index < 0) return;
  if (still) drawing.jumpTo(index);
  else drawing.glideTo(index);
}

const isShown = (shown: Shown | undefined, now: Shown) =>
  shown?.data === now.data && shown.positions === now.positions;

/** Brings the drawing to `view`. Where neither the data nor a place has changed, only the styles do. */
export function present(
  drawing: Pick<Drawing, "show" | "restyle" | "fit" | "jumpTo" | "glideTo">,
  places: Pick<Positions, "forget" | "update">,
  shown: Shown | undefined,
  { data, visible, layout, layoutOptions, styles }: View,
  wish: Wish,
): Shown {
  if (wish.anew) places.forget();
  const { positions, fit } = places.update(data, layout, layoutOptions);
  const now = { data: visible, positions };
  if (isShown(shown, now)) drawing.restyle(styles);
  else drawing.show(visible, styles, positions);
  if (fit || wish.whole) drawing.fit(positions);
  flyTo(drawing, visible, wish);
  return now;
}
