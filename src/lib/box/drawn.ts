// What the parts of the drawing know of a box that is measured. Types only: the code is loaded when a graph has one.
import type { DrawnNode } from "../graph.ts";
import type { GraphData } from "../data.ts";
import type { Sight } from "../edge-look.ts";
import type { Boxes } from "../layout/seen.ts";
import type { boxOf, Place } from "../layout/place.ts";
import type { Cover } from "../names/choice.ts";
import type { Spot, Text } from "../names/spots.ts";
import type { Disc } from "../names/through.ts";
import type { DataIssue, GraphNode, LayoutRoom } from "../types.ts";

/** How a box is seen at the moment */
export interface BoxSeen {
  /** Of its middle on the screen */
  readonly x: number;
  readonly y: number;
  /** Of its size at 1:1 */
  readonly share: number;
  readonly fill: string;
  readonly border: {
    readonly color: string;
    /** At 1:1 */
    readonly width: number;
  };
  /** The `textColor` on this ground, if it has one */
  readonly ink: string | undefined;
  readonly muted: boolean;
}

/** Where a box is on the screen */
export interface Standpoint {
  /** Of its middle */
  readonly at: Place;
  /** Of its size at 1:1 */
  readonly share: number;
}

export interface DrawnBox {
  /** In pixels at 1:1 */
  readonly w: number;
  readonly h: number;
  /** Its name does not stand whole in it */
  readonly isCut: boolean;
  /** What tells one that is written so from another */
  readonly said: string;
  /** Writes its name and note, on a context that has the font; `line` is the height of one */
  readonly write: (
    context: CanvasRenderingContext2D,
    line: number,
    seen: BoxSeen,
  ) => void;
  /** How much of a way on the screen lies in it, from its middle to where that leaves it, at this share of its size */
  readonly covered: (way: readonly Place[], share: number) => number;
  /** Discs that cover it, for names to keep off, around its middle */
  readonly discs: (x: number, y: number) => readonly Disc[];
  /** Where its whole name is written off it: over it, or under it where there is no room over it */
  readonly stand: (
    name: string,
    text: Text,
    standpoint: Standpoint,
  ) => Place & { readonly spot: Spot };
  /**
   * How far over its middle must be in view, in pixels at this zoom, for it not to lie under what covers the view there;
   * undefined where it does not. `at`: of its middle on the screen
   */
  readonly under: (at: Place, zoom: number, cover: Cover) => number | undefined;
  /** These bounds with the box of a node at this place in the graph */
  readonly widen: (bounds: Bounds, at: Place) => Bounds;
}

export type Bounds = ReturnType<typeof boxOf>;

/** A layout's room, with what tells when it is another one */
export interface Room extends LayoutRoom {
  readonly key: string;
  /** For the layouts of the package */
  readonly boxes?: Boxes | undefined;
  /** To be told where the layout has put the nodes */
  readonly placed: (
    places: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  ) => void;
}

/** The boxes of a graph, measured */
export interface Sized {
  /** Whether any node is a box: a look may say what no box can be made of */
  readonly isAny: boolean;
  /** What of the look cannot be used */
  readonly issues: readonly DataIssue[];
  /** What tells one set of sizes from another */
  readonly key: string;
  readonly placed: Room["placed"];
  /** By the id of a node; undefined for one that is no box */
  readonly of: (id: string) => DrawnBox | undefined;
  /** What the drawing is to have of a node, in place of what it has of a dot */
  readonly dress: (
    node: GraphNode,
    look: Pick<DrawnNode, "color" | "states">,
    sight: Sight,
  ) => Partial<DrawnNode>;
  readonly data: GraphData;
}
