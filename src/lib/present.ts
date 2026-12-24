import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { Drawn } from "./layout/drawn.ts";
import { namingOf } from "./layout/naming.js";
import { usualDistance } from "./layout/place-new.js";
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

// How far apart its layout lets nodes be taken to stand. Where some are hidden the others stand further apart, and are
// taken to by as much: where the layout has placed them, since nodes on their way may still be on one place
function apartOf(
  { data, visible }: View,
  { places, apart }: Partial<Drawn> = {},
): number | null {
  if (!places || apart === undefined) return null;
  if (visible.nodes.length === data.nodes.length) return apart;
  const left = visible.nodes.flatMap(({ id }) => places.get(id) ?? []);
  return (apart * usualDistance(left)) / usualDistance(places);
}

type Moving = Partial<Pick<Positions, "run" | "moving" | "drawn" | "active">> &
  Pick<Positions, "runOf">;

function draw(
  drawing: Pick<Drawing, "show" | "restyle">,
  shown: Shown | undefined,
  now: Shown,
  view: View,
  { run, moving, drawn, active, runOf }: Moving,
  anew: boolean,
): void {
  const { styles } = view;
  if (isShown(shown, now)) drawing.restyle(styles);
  else
    drawing.show(
      now.data,
      styles,
      now.positions,
      {
        arrived: moving === undefined,
        settling: run !== undefined,
        ...{ anew, apart: apartOf(view, drawn) },
        inPixels: active !== undefined,
        ...{ naming: namingOf(now.data, drawn) },
      },
      runOf,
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
