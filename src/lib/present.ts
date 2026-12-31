import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing.ts";
import type { Drawn } from "./layout/drawn.ts";
import { namingOf } from "./layout/naming.js";
import { usualDistance } from "./layout/place-new.js";
import type { Places } from "./layout/place.ts";
import type { Positions } from "./layout/positions.ts";
import type { Styles } from "./style.ts";
import type {
  GraphLayout,
  LayoutFunction,
  LayoutOptions,
  ResolvedLayout,
} from "./types.ts";

/** What a drawing shows */
export interface Shown {
  readonly data: GraphData;
  readonly positions: Places;
  /** What tells one set of boxes and their sizes from another */
  readonly sizes?: string | undefined;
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
  /** The view at the node with this id, or with these nodes in it */
  readonly to?: string | readonly string[] | undefined;
  /** Without a glide */
  readonly still: boolean;
  /**
   * It was done before the graph was seen, and the view is there by now: a glide from the whole graph would leave that
   * and come back
   */
  readonly isAgain?: boolean;
}

export const NO_WISH: Omit<Wish, "still"> = {
  anew: false,
  whole: false,
  zoom: 0,
};

/** Whether the view goes there without a glide */
export const isJump = ({ still, isAgain }: Wish) => still || isAgain === true;

/** Whether it is one node and not some. In unchecked data an id may be a number */
export const isOne = (to: Wish["to"]): to is string =>
  to !== undefined && !Array.isArray(to);

/** Which layout the nodes stand in, or that it is one of the application's own */
export const laidBy = ({
  active,
}: Pick<Positions, "active">): ResolvedLayout | "own" => active ?? "own";

type Moves = Pick<Drawing, "fit" | "fitTo" | "jumpTo" | "glideTo" | "zoom">;

function flyTo(
  drawing: Moves,
  { nodes }: GraphData,
  to: string,
  still: boolean,
): void {
  if (!nodes.some(({ id }) => id === to)) return;
  if (still) drawing.jumpTo(to);
  else drawing.glideTo(to);
}

// Those of them that are not hidden. All there are is the whole graph, which has the places of hidden nodes too
function fitTo(
  drawing: Moves,
  { data, visible }: Pick<View, "data" | "visible">,
  places: Places,
  to: readonly string[],
  still: boolean,
): void {
  const asked = new Set(to);
  const ids = visible.nodes.map(({ id }) => id).filter((id) => asked.has(id));
  if (ids.length === 0) return;
  if (ids.length === data.nodes.length) drawing.fit(places);
  else drawing.fitTo(ids, still);
}

function move(
  drawing: Moves,
  view: Pick<View, "data" | "visible">,
  places: Places,
  wish: Wish,
): void {
  const { to } = wish;
  const still = isJump(wish);
  if (isOne(to)) flyTo(drawing, view.visible, to, still);
  else if (to) fitTo(drawing, view, places, to, still);
  if (wish.zoom !== 0) drawing.zoom(wish.zoom, still);
}

/** What is asked of the view, done on a picture that stays as it is. Zooms are the wishes' own (wishes.ts) */
export function moveOn(
  drawing: Moves,
  { data, positions }: Shown,
  wish: Wish,
): void {
  if (wish.whole) drawing.fit(positions);
  const view = { data, visible: data };
  move(drawing, view, positions, { ...wish, zoom: 0 });
}

export const isShown = (shown: Shown | undefined, now: Shown) =>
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

type Moving = Partial<
  Pick<Positions, "run" | "moving" | "awaited" | "drawn" | "active">
> &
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

// Also where only the boxes are others: a view that shows the graph whole is then to do so again. Not while nodes move:
// the end of that places them
const isToPlace = (
  shown: Shown | undefined,
  { positions, sizes }: Shown,
  { areThere, isMoving }: { areThere: boolean; isMoving: boolean },
): boolean =>
  positions === shown?.positions
    ? !isMoving && sizes !== shown.sizes
    : areThere;

// Where the nodes move the view goes with them later, as it does here where they are at their places at once
function show(
  drawing: Pick<Drawing, "fit" | "place">,
  shown: Shown | undefined,
  now: Shown,
  { whole, still }: Wish,
  there: { areThere: boolean; isMoving: boolean },
): void {
  const { positions } = now;
  if (whole) drawing.fit(positions);
  else if (isToPlace(shown, now, there)) drawing.place(positions, true, still);
}

// Has the nodes set out, and answers whether they are to be seen at their places at once: when `still`, also at those they
// have until the change is over
function begin(
  drawing: Pick<Drawing, "stay">,
  places: Pick<Positions, "settle"> & Moving,
  still: boolean,
): boolean {
  if (!places.settle(still)) return still;
  const isOver = (places.awaited ?? places.moving) === undefined;
  drawing.stay(still && !isOver);
  return still || isOver;
}

/** Brings the drawing to `view`. Where neither the data nor a place has changed, only the styles do. */
export function present(
  drawing: Pick<
    Drawing,
    | "show"
    | "restyle"
    | "fit"
    | "fitTo"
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
  const areThere = begin(drawing, places, wish.still);
  const now = { data: visible, positions, sizes: view.styles.sized?.key };
  draw(drawing, shown, now, view, places, fit);
  const there = { areThere, isMoving: places.moving !== undefined };
  show(drawing, shown, now, { ...wish, whole: fit || wish.whole }, there);
  move(drawing, view, positions, wish);
  return now;
}
