// GraphView over the real drawing (real-drawing.ts), seen from the lines: how the library is told to draw each one, what
// is written on the canvas of the names, and what the library tells of a pointer on a line.
import { vi } from "vitest";
import { own } from "../src/lib/own.ts";
import type { GraphEdge } from "../src/lib/index.ts";
import type { Browser } from "./drawn-graph.ts";
import { FakeSigma } from "./fake-sigma.ts";
import { recorder } from "./label-stage.ts";
import { realGraph, SQUARE, type At } from "./real-drawing.ts";
import { told } from "./real-pointer.ts";

/** An edge as an application that names its edges has it */
export type Named = GraphEdge & { readonly id?: unknown };

type Attributes = Readonly<Record<string, unknown>>;
type Drawn<Value> = (edge: Attributes, state: object) => Value;
interface EdgeStyles {
  readonly edges: {
    readonly color: Drawn<string>;
    readonly size: Drawn<number>;
    readonly depth: Drawn<string>;
  };
}

/** A canvas that records, for what the drawing writes its names on. `share`: of a letter's width to the font */
function inked(share: number) {
  let ink: ReturnType<typeof recorder> | undefined;
  vi.spyOn(FakeSigma.prototype, "createCanvas").mockImplementation(function (
    this: FakeSigma,
  ) {
    const canvas = document.createElement("canvas");
    this.container.append(canvas);
    ink = recorder(canvas, share);
    return canvas;
  });
  return () => ink!.drawn().filter(({ does }) => does === "fill");
}

export async function edgeGraph(
  edges: readonly Named[],
  props: object = {},
  {
    at = SQUARE,
    share = 0.5,
    ...on
  }: Browser & { at?: At; share?: number } = {},
) {
  const written = inked(share);
  const it = await realGraph(at, { edges, ...props }, on);
  const { sigma } = it;
  // jsdom has no font of its own, without which no text has a size
  sigma.container.style.fontStyle = "normal";
  sigma.container.style.fontSize = "16px";
  const keyOf = (edge: GraphEdge): string => {
    const key = sigma.graph.findEdge(
      (_, drawn) => own(drawn.edge) === (edge as object),
    );
    if (key === undefined) throw new Error("the edge is not drawn");
    return key;
  };
  const tell = (name: string, key: string) =>
    sigma.events.emit(name, {
      edge: key,
      event: told("move", { x: 500, y: 300 }),
      preventSigmaDefault: () => undefined,
    });
  return {
    ...it,
    keyOf,
    /** How the library is told to draw the line of this edge */
    looks: (edge: GraphEdge) => {
      const key = keyOf(edge);
      const { color, size, depth } = (sigma.styles as EdgeStyles).edges;
      const drawn = sigma.graph.getEdgeAttributes(key) as unknown as Attributes;
      const state = sigma.getEdgeState(key);
      return {
        color: color(drawn, state),
        width: size(drawn, state) / 2,
        isOnTop: depth(drawn, state) === "topEdges",
      };
    },
    /** The lines of text on the canvas of the names, each with where it is: `y` is its middle */
    written: () => {
      sigma.refresh();
      return written();
    },
    texts: () => {
      sigma.refresh();
      return written().map(({ text }) => text);
    },
    /** The library finds the line of this edge under the pointer, which it has hovered then */
    pointTo: (edge: GraphEdge) => {
      const key = keyOf(edge);
      sigma.setEdgeState(key, { isHovered: true });
      tell("enterEdge", key);
    },
    pointOff: (edge: GraphEdge) => {
      const key = keyOf(edge);
      sigma.setEdgeState(key, { isHovered: false });
      tell("leaveEdge", key);
    },
    /** The button comes down on the line of this edge */
    down: (edge: GraphEdge) => {
      const key = keyOf(edge);
      sigma.events.emit("downEdge", {
        edge: key,
        event: told("down", { x: 500, y: 300 }),
      });
    },
    up: (x = 500) => {
      sigma.events.emit("clickEdge", {
        event: told("up", { x, y: 300 }),
        preventSigmaDefault: () => undefined,
      });
    },
  };
}

export type Lines = Awaited<ReturnType<typeof edgeGraph>>;

/** For a file's `afterEach` */
export function cleared(): void {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}
