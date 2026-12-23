import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import { runsOf } from "./layout/drawn.js";
import { namingOf } from "./layout/naming.js";
import type { Places } from "./layout/place.ts";
import type { Positions } from "./layout/positions.ts";
import type { Styles } from "./style.ts";
import type { GraphLayout, LayoutFunction, LayoutOptions } from "./types.ts";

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
  readonly layout: GraphLayout | LayoutFunction;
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
  readonly zoom: number;
  /** The view at the node with this id */
  readonly to?: string | undefined;
  /** Without a glide */
  readonly still: boolean;
}

export const NO_WISH: Omit<Wish, "still"> = {
  anew: false,
  whole: false,
  zoom: 0,
};

/** What is asked for by now, after `before`, which was overtaken by a graph that is yet to be shown whole */
export function after(
  before: Omit<Wish, "still">,
  now: Omit<Wish, "still">,
): Omit<Wish, "still"> {
  if (now.whole || now.anew) return now;
  return { ...now, to: now.to ?? before.to, zoom: now.zoom + before.zoom };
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
  if (wish.zoom !== 0) drawing.zoom(wish.zoom, wish.still);
}

const isShown = (shown: Shown | undefined, now: Shown) =>
  shown?.data === now.data && shown.positions === now.positions;

type Moving = Partial<Pick<Positions, "run" | "moving" | "drawn" | "active">>;

function draw(
  drawing: Pick<Drawing, "show" | "restyle">,
  shown: Shown | undefined,
  now: Shown,
  { data, styles }: View,
  { run, moving, drawn, active }: Moving,
  anew: boolean,
): void {
  if (isShown(shown, now)) drawing.restyle(styles);
  else
    drawing.show(
      now.data,
      styles,
      now.positions,
      {
        arrived: moving === undefined,
        settling: run !== undefined,
        ...{ anew, apart: drawn?.apart ?? null },
        inPixels: active !== undefined,
        ...{ naming: namingOf(now.data, drawn) },
      },
      runsOf(data, drawn),
    );
}

// Where the nodes move the view goes with them later, as it does here where they are at their places at once
function show(
  drawing: Pick<Drawing, "fit" | "place">,
  shown: Shown | undefined,
  { positions }: Shown,
  { whole, still }: Wish,
): void {
  if (whole) drawing.fit(positions);
  else if (still && positions !== shown?.positions)
    drawing.place(positions, true, true);
}

/** Brings the drawing to `view`. Where neither the data nor a place has changed, only the styles do. */
export function present(
  drawing: Pick<
    Drawing,
    | "show"
    | "restyle"
    | "fit"
    | "jumpTo"
    | "glideTo"
    | "zoom"
    | "stay"
    | "place"
  >,
  places: Pick<Positions, "forget" | "update" | "settle"> & Moving,
  shown: Shown | undefined,
  view: View,
  wish: Wish,
): Shown {
  const { data, visible, layout, layoutOptions } = view;
  if (wish.anew) places.forget();
  const { positions, fit } = places.update(data, layout, layoutOptions);
  if (places.settle(wish.still)) drawing.stay();
  const now = { data: visible, positions };
  draw(drawing, shown, now, view, places, fit);
  show(drawing, shown, now, { ...wish, whole: fit || wish.whole });
  move(drawing, visible, wish);
  return now;
}
