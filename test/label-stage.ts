// A stage for the labels: a canvas that records what it is told, and a fake of the drawing library that says where things
// are.
import { afterEach, beforeEach, vi } from "vitest";
import type { GraphData } from "../src/lib/data.ts";
import type { Drawn } from "../src/lib/edge-line.ts";
import { Keys, toGraph } from "../src/lib/graph.ts";
import { labels } from "../src/lib/labels.ts";
import { dottedAt } from "../src/lib/legible.ts";
import type { NameRoom } from "../src/lib/layout/drawn.ts";
import type { Naming } from "../src/lib/layout/naming.ts";
import type { Place, Places } from "../src/lib/layout/place.ts";
import { resolveStyles } from "../src/lib/style.ts";

export const INK = "rgb(1, 2, 3)";
export const SURFACE = "rgb(250, 251, 252)";
export const SIZE = 10;
// A label stands apart from the direction of the page, by two characters that are not seen
const seen = (text: string) => text.replace(/[\u2068\u2069]/g, "");

export interface Ink {
  readonly does: "outline" | "fill" | "plate" | "border";
  readonly text: string;
  readonly colour: string;
  readonly font: string;
  /** In CSS pixels: a text's left end and its line, a plate's box */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** How the lines of its outline meet */
  readonly join: string;
  /** Of a plate or a border: its corners are cut round */
  readonly isRounded: boolean;
  /** Of a border or an outline: how wide, and how opaque the canvas draws then */
  readonly line: number;
  readonly alpha: number;
}

// The box around the points of a path, and whether one of its parts is curved
function paths() {
  let points: [number, number][] = [];
  let isRounded = false;
  const add = (...pairs: [number, number][]) => void points.push(...pairs);
  const box = () => {
    const [xs, ys] = [0, 1].map((side) => points.map((point) => point[side]));
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
  };
  const rect = (x: number, y: number, width: number, height: number) =>
    add([x, y], [x + width, y + height]);
  return {
    box,
    isRounded: () => isRounded,
    methods: {
      beginPath: () => {
        points = [];
        isRounded = false;
      },
      closePath: () => undefined,
      moveTo: (x: number, y: number) => add([x, y]),
      lineTo: (x: number, y: number) => add([x, y]),
      rect,
      roundRect: (
        x: number,
        y: number,
        width: number,
        height: number,
        radii: unknown = 0,
      ) => {
        rect(x, y, width, height);
        isRounded = [radii].flat().some(Boolean);
      },
      arcTo: (x: number, y: number, to: number, down: number, r: number) => {
        add([x, y], [to, down]);
        isRounded ||= r > 0;
      },
      arc: (x: number, y: number, r: number) => {
        add([x - r, y - r], [x + r, y + r]);
        isRounded = true;
      },
      quadraticCurveTo: (a: number, b: number, x: number, y: number) => {
        add([a, b], [x, y]);
        isRounded = true;
      },
      bezierCurveTo: (...to: number[]) => {
        add([to[0], to[1]], [to[2], to[3]], [to[4], to[5]]);
        isRounded = true;
      },
    },
  };
}

// A 2D context that records. A character is half as wide as the font is high, unless another share is given, and three
// times that once a font has loaded. As a canvas does it keeps what has been drawn since all of it was last cleared, takes no value it does not know,
// and writes from the right end where the page is written from right to left and nothing else is said
export function recorder(canvas: HTMLCanvasElement, share = 0.5) {
  let drawn: Ink[] = [];
  let wider = 1;
  let measured = 0;
  let made = 0;
  const sides = { width: 300, height: 150 };
  const clear = () => {
    drawn = [];
  };
  const fresh = {
    font: "10px sans-serif",
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    textAlign: "start",
    textBaseline: "alphabetic",
    lineJoin: "miter",
    miterLimit: 10,
    direction: "inherit",
    globalAlpha: 1,
  };
  let transform = [1, 0, 0];
  const path = paths();
  const saved: [typeof fresh, number[]][] = [];
  const pixels = () => Number(/([\d.]+)px/.exec(context.font)?.[1]);
  const put = (
    does: Ink["does"],
    text: string,
    colour: string,
    [x, y, width, height]: number[],
    isRounded = false,
  ) => {
    const [scale, dx, dy] = transform;
    const ratio = window.devicePixelRatio;
    drawn.push({
      does,
      text,
      colour,
      font: context.font,
      x: (x * scale + dx) / ratio,
      y: (y * scale + dy) / ratio,
      width: (width * scale) / ratio,
      height: (height * scale) / ratio,
      join: context.lineJoin,
      isRounded,
      line: (context.lineWidth * scale) / ratio,
      alpha: context.globalAlpha,
    });
  };
  const sizeOf = (text: string) => {
    const width = text.length * share * pixels() * wider;
    const half = pixels() / 2;
    return {
      width,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: width,
      actualBoundingBoxAscent: half,
      actualBoundingBoxDescent: half,
      fontBoundingBoxAscent: half,
      fontBoundingBoxDescent: half,
    };
  };
  const written = (text: string, x: number, y: number) => {
    const { width } = sizeOf(text);
    const isFromRight = canvas.closest("[dir]")?.getAttribute("dir") === "rtl";
    const ends: Record<string, number> = {
      left: x,
      center: x - width / 2,
      right: x - width,
      end: isFromRight ? x : x - width,
    };
    const start = isFromRight ? x - width : x;
    // On its line a letter's middle is about a third of its font above that
    const middle = context.textBaseline === "middle" ? y : y - pixels() / 3;
    return [ends[context.textAlign] ?? start, middle, width, pixels()];
  };
  const context = {
    ...fresh,
    canvas,
    measureText: (text: string) => {
      measured += 1;
      return sizeOf(seen(text));
    },
    clearRect: (x: number, y: number, width: number, height: number) => {
      const [scale, dx, dy] = transform;
      const isAll =
        x * scale + dx <= 0 &&
        y * scale + dy <= 0 &&
        (x + width) * scale + dx >= sides.width &&
        (y + height) * scale + dy >= sides.height;
      if (isAll) clear();
    },
    save: () => {
      const { ...state } = fresh;
      for (const key of Object.keys(fresh) as (keyof typeof fresh)[])
        Object.assign(state, { [key]: context[key] });
      saved.push([state, transform]);
    },
    restore: () => {
      const before = saved.pop();
      if (!before) return;
      Object.assign(context, before[0]);
      transform = before[1];
    },
    setTransform: (scale: number, ...[, , , dx = 0, dy = 0]: number[]) => {
      transform = [scale, dx, dy];
    },
    resetTransform: () => {
      transform = [1, 0, 0];
    },
    scale: (by: number) => {
      transform = [transform[0] * by, transform[1], transform[2]];
    },
    translate: (x: number, y: number) => {
      const [scale, dx, dy] = transform;
      transform = [scale, dx + x * scale, dy + y * scale];
    },
    ...path.methods,
    fill: () =>
      put("plate", "", String(context.fillStyle), path.box(), path.isRounded()),
    stroke: () =>
      put(
        "border",
        "",
        String(context.strokeStyle),
        path.box(),
        path.isRounded(),
      ),
    fillRect: (...box: number[]) =>
      put("plate", "", String(context.fillStyle), box),
    strokeRect: (...box: number[]) =>
      put("border", "", String(context.strokeStyle), box),
    strokeText: (text: string, x: number, y: number) =>
      put(
        "outline",
        seen(text),
        String(context.strokeStyle),
        written(seen(text), x, y),
      ),
    fillText: (text: string, x: number, y: number) =>
      put(
        "fill",
        seen(text),
        String(context.fillStyle),
        written(seen(text), x, y),
      ),
  };
  // Setting a canvas's side clears it and forgets the context's state
  for (const side of ["width", "height"] as const)
    Object.defineProperty(canvas, side, {
      get: () => sides[side],
      set: (value: number) => {
        sides[side] = value;
        made += 1;
        clear();
        Object.assign(context, fresh);
        transform = [1, 0, 0];
      },
    });
  canvas.getContext = ((kind: string) =>
    kind === "2d"
      ? context
      : null) as unknown as HTMLCanvasElement["getContext"];
  return {
    drawn: () => drawn,
    /** How many texts have been measured since the last look */
    measured: () => {
      const count = measured;
      measured = 0;
      return count;
    },
    /** How often a side of the canvas has been set, for which a browser makes it anew */
    made: () => made,
    loadFont: () => {
      wider = 3;
    },
  };
}

type Mark = "selected" | "spotlit" | "muted" | "pointed";
const REST = {
  selected: false,
  spotlit: false,
  muted: false,
  pointed: false,
};

/** The way of labels, told as the drawing is told it */
export const wayOf = (writer: object, now: unknown): void =>
  (writer as { setLabels?: (now: unknown) => void }).setLabels?.(now);

// Three nodes in a column of 20 units: at one pixel to a unit only the hub's label has room, further in all have. A
// fourth is further down. The hub, b, has most of the edges
export const COLUMN: GraphData = {
  nodes: ["a", "b", "c", "far"].map((id) => ({ id, label: `Label ${id}` })),
  edges: [
    { source: "a", target: "b", type: "is_a" },
    { source: "c", target: "b", label: "part of" },
    { source: "far", target: "b" },
  ],
};
export const PLACES = new Map([
  ["a", { x: 0, y: 0 }],
  ["b", { x: 0, y: 10 }],
  ["c", { x: 0, y: 20 }],
  ["far", { x: 0, y: -60 }],
]);
// Pixels to a unit where the labels of the column have no room, and where they do
export const FAR = 1;
export const NEAR = 8;

// What a layout in one column tells of the names: each stands right of its node, on one line, or waits
function inColumn({ nodes }: GraphData): Naming {
  const room: NameRoom = { side: "right", lines: 1, width: 200, only: true };
  const order = nodes.map(({ id }) => id);
  return {
    order,
    ranks: new Map(),
    parents: new Map(),
    rooms: new Map(order.map((id) => [id, room])),
  };
}

// `full`: pixels to a unit from which nodes are drawn at their full size; further out they shrink with the distances, but
// stay dots, as the view has it. The whole graph is seen at 1. The names are those of a layout in one column
export function stage(data = COLUMN, places: Places = PLACES, full = 0) {
  const element = document.createElement("div");
  // As the stylesheet has it: the token --skg-label is the element's colour
  element.style.color = INK;
  element.style.backgroundColor = SURFACE;
  element.style.font = "italic 16px Georgia";
  const canvas = document.createElement("canvas");
  element.append(canvas);
  document.body.append(element);
  const { drawn, measured, made, loadFont } = recorder(canvas);
  const keys = new Keys();
  const styled = (of: GraphData) =>
    resolveStyles(of, { graphStyle: { node: { size: SIZE } } });
  let graph = toGraph(data, styled(data), places, keys);
  let screen = { width: 800, height: 1600 };
  let zoom = FAR;
  // Without room all nodes are drawn at one spot
  let room = 1;
  // Pixels to a unit where the whole graph is seen
  let whole = 1;
  let from: Place = { x: 100, y: 600 };
  const marks = new Map<string, Partial<Record<Mark, boolean>>>();
  let hoveredEdge: string | undefined;
  const redraw = vi.fn();
  let share = 1;
  const it = labels(canvas, {
    element,
    sigma: {
      getGraph: () => graph,
      getDimensions: () => screen,
      getCamera: () => ({ ratio: whole / zoom }),
      graphToViewport: ({ x, y }: Place) => ({
        x: from.x + x * zoom * room,
        y: from.y - y * zoom * room,
      }),
      getNodeState: (key: string) => ({ ...REST, ...marks.get(key) }),
      getEdgeState: (key: string) => ({
        muted: false,
        isHovered: key === hoveredEdge,
      }),
    },
    // As the view answers it: now, or at another ratio of the camera
    share: (ratio = whole / zoom) =>
      full === 0 ? share : dottedAt(Math.min(1, whole / ratio / full), SIZE),
    // Of a view that shows only a part
    middle: () => undefined,
    covers: () => [],
    redraw,
  });
  const look = () => {
    it.draw();
    return drawn();
  };
  const texts = () =>
    look()
      .filter(({ does }) => does === "fill")
      .map(({ text }) => text);
  const spot = (id: string) => {
    const { x, y } = graph.getNodeAttributes(keys.of(id));
    return { x: from.x + x * zoom, y: from.y - y * zoom };
  };
  it.moved({ arrived: true, naming: inColumn(data) });
  return {
    it,
    /** The keys of nodes, by which the drawing knows them */
    keys: (...ids: string[]) => ids.map((id) => keys.of(id)),
    element,
    canvas,
    redraw,
    /** Another way of labels */
    way: (now: unknown) => wayOf(it, now),
    setShare: (now: number) => {
      share = now;
    },
    setFull: (now: number) => {
      full = now;
    },
    setRoom: (now: number) => {
      room = now;
    },
    /** A node as a style has it */
    setNode: (id: string, look: object) =>
      graph.mergeNodeAttributes(keys.of(id), look),
    /** The line of an edge, by its place in the data, as a layout or a style has it */
    setLine: (index: number, line: Drawn) =>
      graph.mergeEdgeAttributes(String(index), line),
    measured,
    made,
    drawn,
    look,
    /** The texts, in the order they are drawn */
    texts,
    /** How a text is written; undefined without it */
    text: (of: string) =>
      look().find(({ does, text }) => does === "fill" && text === of),
    spot,
    zoomTo: (now: number) => {
      zoom = now;
    },
    pan: (x: number, y: number) => {
      from = { x: from.x + x, y: from.y + y };
    },
    resize: (width: number, height: number) => {
      screen = { width, height };
    },
    /** Another window: the whole graph is drawn at another size */
    enlarge: (by: number) => {
      whole *= by;
      zoom *= by;
    },
    mark: (id: string, ...as: Mark[]) =>
      marks.set(
        keys.of(id),
        Object.fromEntries(as.map((mark) => [mark, true])),
      ),
    hoverEdge: (index?: number) => {
      hoveredEdge = index === undefined ? undefined : String(index);
    },
    current: (id?: string) => it.current(id && keys.of(id)),
    show: (now: GraphData, at: Places = places) => {
      graph = toGraph(now, styled(now), at, keys);
      it.changed();
    },
    move: (id: string, to: Place) => graph.mergeNodeAttributes(keys.of(id), to),
    loadFont: () => {
      loadFont();
      document.fonts.dispatchEvent(new Event("loadingdone"));
    },
  };
}

/** For a file's tests: jsdom has no fonts to load, and the screen has one pixel to one of the page's */
export function withFonts(): void {
  beforeEach(() => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: Object.assign(new EventTarget(), { ready: Promise.resolve() }),
    });
    vi.stubGlobal("devicePixelRatio", 1);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "fonts");
    document.body.replaceChildren();
  });
}
