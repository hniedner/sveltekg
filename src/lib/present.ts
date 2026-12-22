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
  /** So many steps closer, or further when negative */
  readonly zoom?: number | undefined;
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
  if (to === undefined || !nodes.some(({ id }) => id === to)) return;
  if (still) drawing.jumpTo(to);
  else drawing.glideTo(to);
}

function move(
  drawing: Pick<Drawing, "jumpTo" | "glideTo" | "zoom">,
  visible: GraphData,
  wish: Wish,
): void {
  flyTo(drawing, visible, wish);
  if (wish.zoom) drawing.zoom(wish.zoom, wish.still);
}

const isShown = (shown: Shown | undefined, now: Shown) =>
  shown?.data === now.data && shown.positions === now.positions;

/** Brings the drawing to `view`. Where neither the data nor a place has changed, only the styles do. */
export function present(
  drawing: Pick<
    Drawing,
    "show" | "restyle" | "fit" | "jumpTo" | "glideTo" | "zoom"
  >,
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
  move(drawing, visible, wish);
  return now;
}
