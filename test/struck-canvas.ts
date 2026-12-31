// What the strokes of struck lines put on their canvas, with a fake of the drawing library that says where things are.
import { vi } from "vitest";
import type { DrawnGraph } from "../src/lib/graph.ts";
import type { Place } from "../src/lib/layout/place.ts";
import type { striking } from "../src/lib/struck.ts";
import type { Styles } from "../src/lib/style.ts";

/** A straight piece that is painted, in pixels of the page */
export interface Painted {
  readonly from: Place;
  readonly to: Place;
  readonly colour: string;
  readonly width: number;
}

interface Seen {
  readonly shown: DrawnGraph;
  readonly onScreen: (place: Place) => Place;
  readonly share: number;
  /** Of pixels of the screen to one of the page */
  readonly ratio: number;
  readonly size: { readonly width: number; readonly height: number };
}

// A canvas whose context keeps what is stroked. As a browser does, setting a side clears all and forgets the state
function sheet(ratio: number) {
  const canvas = document.createElement("canvas");
  let painted: Painted[] = [];
  let pieces: [Place, Place][] = [];
  let last = { x: 0, y: 0 };
  let scale = 1;
  const onPage = ({ x, y }: Place) => ({
    x: (x * scale) / ratio,
    y: (y * scale) / ratio,
  });
  const context = {
    strokeStyle: "",
    lineWidth: 1,
    scale: (by: number) => void (scale *= by),
    beginPath: () => void (pieces = []),
    moveTo: (x: number, y: number) => void (last = { x, y }),
    lineTo: (x: number, y: number) => void pieces.push([last, { x, y }]),
    stroke: () =>
      void painted.push(
        ...pieces.map(([from, to]) => ({
          from: onPage(from),
          to: onPage(to),
          colour: context.strokeStyle,
          width: (context.lineWidth * scale) / ratio,
        })),
      ),
  };
  for (const side of ["width", "height"] as const)
    Object.defineProperty(canvas, side, {
      set: () => {
        painted = [];
        pieces = [];
        scale = 1;
      },
    });
  canvas.getContext = ((kind: string) =>
    kind === "2d"
      ? context
      : null) as unknown as HTMLCanvasElement["getContext"];
  return { canvas, painted: () => painted };
}

/** `tell` hands the strokes the styles, `draw` draws a picture, `lose` takes the drawing away */
export function paintedBy(make: typeof striking, seen: Seen) {
  vi.stubGlobal("devicePixelRatio", seen.ratio);
  const { canvas, painted } = sheet(seen.ratio);
  const canvases: HTMLCanvasElement[] = [];
  const listeners = new Map<string, () => void>();
  const sigma = {
    getGraph: () => seen.shown,
    getDimensions: () => seen.size,
    graphToViewport: seen.onScreen,
    getNodeState: () => ({}),
    getEdgeState: () => ({}),
    createCanvas: () => {
      canvases.push(canvas);
      return canvas;
    },
    on: (name: string, listener: () => void) =>
      void listeners.set(name, listener),
  };
  const tell = make(
    sigma as unknown as Parameters<typeof striking>[0],
    () => seen.share,
    (styles: Styles) => styles,
  );
  return {
    tell,
    canvases,
    painted,
    draw: () => listeners.get("afterRender")?.(),
    lose: () => listeners.get("webglContextLost")?.(),
  };
}
