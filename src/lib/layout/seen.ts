/** What a layout knows of how the graph will be seen. One unit of a layout is one pixel at full size */
export interface Seen {
  /** Of a text on the screen, however long it is: how much of a name is written is up to the layout */
  readonly width: (text: string) => number;
  /** Of a line of text */
  readonly line: number;
  /** The view, in pixels */
  readonly view: { readonly width: number; readonly height: number };
  /** The share of their size that letters have where the graph is whole; closer they soon have all of it */
  readonly letters?: number;
  /** Of a graph that has any */
  readonly boxes?: Boxes | undefined;
  /** Whether a node is in view by now, before the graph changes */
  readonly isSeen?: ((id: string) => boolean) | undefined;
}

export interface Boxes {
  /** The sides of a node that is a box, in pixels at 1:1, by its id */
  readonly of: (
    id: string,
  ) => { readonly w: number; readonly h: number } | undefined;
  /** What tells one set of sizes from another */
  readonly key: string;
}

/** Without a browser */
export const UNSEEN: Seen = {
  width: (text) => 7 * text.length,
  line: 16,
  view: { width: 1280, height: 720 },
};

/** The radius of a node */
export const RADIUS = 10;

/** The view's sides, or the usual ones while it has none, as a hidden one */
export const sidesOf = ({ view }: Pick<Seen, "view">): Seen["view"] =>
  view.width > 0 && view.height > 0 ? view : UNSEEN.view;

/** These sides for names of full size: smaller letters are as those in so much larger a view */
export function viewOf({ view, letters = 1 }: Seen): Seen["view"] {
  const { width, height } = sidesOf({ view });
  return { width: width / letters, height: height / letters };
}
