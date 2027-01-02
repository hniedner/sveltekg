// What the module that draws offers and tells, for those that must not import the drawing library.
import type { GraphData } from "./data.ts";
import type { Ruler } from "./label-pen.ts";
import type { LabelWay } from "./label-way.ts";
import type { RunOf } from "./layout/drawn.ts";
import type { Place, Places } from "./layout/place.ts";
import type { Movement } from "./labels.ts";
import type { Dot } from "./minimap.ts";
import type { nodeStates } from "./states.ts";
import type { Styles } from "./style.ts";
import type { GraphEdge, GraphNode, PictureOptions } from "./types.ts";

export interface Drawing {
  /** Replaces what is drawn, whose nodes are on their way or have arrived; the view stays where it is */
  show(
    data: GraphData,
    styles: Styles,
    places: Places,
    movement: Movement,
    runOf: RunOf,
  ): void;
  /** Other styles for what is drawn, which stays where it is */
  restyle(styles: Styles): void;
  /** By which a layout measures the names of the graph that is shown next, as they are written then */
  ruler(): Ruler;
  /** Marks what is selected and what is muted, by node id and by the edges' order */
  mark(
    nodes: ReturnType<typeof nodeStates>,
    edgeMuted: readonly boolean[],
  ): void;
  /** Marks the chosen lines and the one that looks hovered from outside, by the ids of the edges */
  markLines(
    chosen: readonly string[] | undefined,
    pointed: string | undefined,
  ): void;
  /** As `onPoint`, of the line under the mouse or a pen */
  onPointLine(listener: (edge: GraphEdge | undefined) => void): () => void;
  /** Lines have the cursor of what can be clicked */
  setClickableLines(are: boolean): void;
  /**
   * Shows the whole of these places, at once. `isNew`: of a graph that is laid out anew, which begins at its top where the
   * drawing has the height of its content and that is more than it may have
   */
  fit(places: Places, isNew?: boolean): void;
  /** Whether it is to be as high as its content, which a graph with a box tells. From when nodes next have their places */
  takeContent?(is: boolean): void;
  /** Moves the view to a node that is drawn, at once or in a glide */
  jumpTo(id: string): void;
  glideTo(id: string): void;
  /**
   * Moves the view so that these nodes, which are drawn, are in it with their names: no closer than to one node, and no
   * further than the whole graph is seen. It keeps them there, as `fit` does the whole, until the user moves it or
   * the graph changes
   */
  fitTo(ids: readonly string[], still: boolean): void;
  /** So many steps closer, or further when negative, about the middle of the view */
  zoom(steps: number, still: boolean): void;
  /** Moves the view by a share of itself; up and right are positive */
  pan(x: number, y: number, still: boolean): void;
  /** Brings a node that is drawn into view, away from its edges. Moves nothing where it already is */
  reveal(id: string, still: boolean): void;
  /** Whether a node is in view, or will be at the end of a glide that is on its way */
  isSeen(id: string): boolean;
  /** Where a node is drawn, in pixels from the top left corner; undefined when it is not */
  spot(id: string): Place | undefined;
  /** As `spot`, of all nodes that are drawn */
  spots(): Places;
  /** Each node that is drawn, at its place in the graph and in the colour it has now */
  dots(): Dot[];
  /** What is in view: the places in the graph at the top left and the bottom right */
  corners(): [Place, Place];
  /** Puts the middle of the view there, at once */
  center(place: Place): void;
  /** How large a node is drawn: its radius in pixels */
  radius(id: string): number;
  /** How large a node that is a box is drawn, in pixels */
  sides?(id: string): { width: number; height: number } | undefined;
  /** Calls `listener` after each time the graph is drawn, until what it returns is called */
  onDrawn(listener: () => void): () => void;
  /**
   * Moves the nodes that are drawn. The view goes with what it was last sent to, unless the user has moved it since;
   * after `stay` only once they have arrived. `still`: it does not glide. `runOf`: how the edges run from now on, if not
   * as before
   */
  place(places: Places, arrived: boolean, still: boolean, runOf?: RunOf): void;
  /**
   * The nodes will move by a change of the graph: the view stays, and goes with nothing it was sent to before. Where it
   * showed the whole graph it does so again once they have arrived, if part of that is out of sight or it is small by
   * then. `isEarly`: the first arrival that is told is not that of the change
   */
  stay(isEarly?: boolean): void;
  /** Puts a node elsewhere, if it is drawn */
  put(id: string, place: Place): void;
  /** Whose the wheel and one finger are, and whether nodes can be dragged. Moves nothing */
  setGestures(gestures: "drawing" | "shared", draggable: boolean): void;
  /** How the names of the nodes are written from now on. Moves neither them nor the view */
  setLabels(way: LabelWay): void;
  /** What lies over the drawing has changed: names are chosen anew. Moves neither nodes nor the view */
  covered(): void;
  /** The node with the keyboard's ring keeps its label, whole, and is pointed at */
  current(id: string | undefined): void;
  /** This node looks as if the pointer were over it, as soon as it is drawn. `onPoint` hears nothing of that */
  point(id: string | undefined): void;
  /**
   * Has one listener hear which node is pointed at, or that none is, once for each change: the one under the mouse or a
   * pen, or the one with the keyboard's ring, whichever came last. A node that passes under a pointer that rests is not.
   * What it returns ends that, for the listener with none
   */
  onPoint(listener: (node: GraphNode | undefined) => void): () => void;
  /** Rejected with the reason where there can be none. The places are those of the whole graph */
  picture(places: Places, options: PictureOptions): Promise<Blob>;
  destroy(): void;
}

/** What the pointer is on; nothing beside the nodes and edges */
export interface Under {
  readonly node?: GraphNode | undefined;
  readonly edge?: GraphEdge | undefined;
  /** It is beside the finger, in its reach (reach.ts) */
  readonly isBeside?: boolean;
  /**
   * With a node that is beside the finger, the line that is under it: its edge, if it is still drawn, and whether the
   * finger is nearer to the middle of the line than to the node (reach.ts)
   */
  readonly line?: {
    readonly edge: GraphEdge | undefined;
    readonly isMiddle: boolean;
  };
  /** The same as it is later on, if it is still drawn */
  readonly now?: () => Under | undefined;
}

export interface DrawingEvents {
  /** Whether nothing is to glide, by now */
  isStill(): boolean;
  /** The letters are others from now on */
  onLetters?(): void;
  /** `waits`: it may yet be the page's */
  onPress(under: Under, event: MouseEvent | TouchEvent, waits: boolean): void;
  /** The press that was told last is told once more, by what else the browser sends of it */
  onAgain(): void;
  /** Fingers move. `keep` has them move nothing, and `stay` keeps the page from scrolling by them */
  onFingers(event: TouchEvent, keep: () => void, stay: () => void): void;
  /** As `onFingers`, of the mouse or a pen */
  onPointer(keep: () => void): void;
  /** A finger is lifted. `keep` has it be no tap */
  onLift(event: TouchEvent, keep: () => void): void;
  /** The browser has taken a finger for itself, as to scroll the page */
  onCancel(): void;
  /** The browser is about to open its own menu. `there` is what it is on by now */
  onMenu(there: Under, event: MouseEvent | TouchEvent): void;
  /** What was pressed last is let go */
  onClick(event: MouseEvent | TouchEvent): void;
  /** `keep` stops the zoom that sigma does */
  onDouble(event: MouseEvent | TouchEvent, keep: () => void): void;
  /**
   * A drag of a node, with the pointer among the places of the graph. Without a node it is gone from under the pointer, and `cancel` is to be
   * called: sigma would ask for it
   */
  onDragStart(
    node: GraphNode | undefined,
    pointer: Place,
    cancel: () => void,
  ): void;
  /** Without a node when it is not drawn any more */
  onDrag(node: GraphNode | undefined, pointer: Place): void;
  /** The browser has taken the drawing's WebGL context away, as it does when a page holds too many */
  onLost(): void;
  onRestored(): void;
}
