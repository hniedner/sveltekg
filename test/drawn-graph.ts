// GraphView with a drawing that only notes what it is asked for: jsdom has no WebGL2, which the drawing library needs.
// What a drawing then shows is for the browser specs.
import { render, waitFor } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { vi } from "vitest";
import type { Drawing, DrawingEvents } from "../src/lib/drawing-types.ts";
import type { Place } from "../src/lib/layout/place.ts";
import { UNSEEN, type Seen } from "../src/lib/layout/seen.ts";
import type { GraphEdge, GraphNode, GraphViewProps } from "../src/lib/index.ts";
import MapHost from "./MapHost.svelte";

export const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
  { id: "c", label: "Chest" },
];
export const edges = [
  { source: "a", target: "b", type: "is_a" },
  { source: "a", target: "c", type: "part_of" },
];

/** The methods of the graph */
export interface Methods {
  relayout(): void;
  fit(): void;
  zoomIn(): void;
  zoomOut(): void;
  flyTo(id: string): void;
  fitNodes(ids: readonly string[]): void;
  toPng(options?: object): Promise<Blob>;
}

export interface Browser {
  /** It draws without a graphics card */
  slow?: boolean;
  /** The user prefers reduced motion */
  still?: boolean;
  /** The size of all elements, if not the usual one */
  view?: Seen["view"];
}

/** A browser that gives WebGL2 */
export function browser({ slow = false, still = false }: Browser = {}): void {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  const context = {
    getExtension: () => null,
    // For the overview map
    scale: () => undefined,
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((
    _: string,
    how?: WebGLContextAttributes,
  ) =>
    slow && how?.failIfMajorPerformanceCaveat
      ? null
      : context) as unknown as HTMLCanvasElement["getContext"]);
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), {
      matches: still && query === "(prefers-reduced-motion: reduce)",
    }),
  );
}

/** The browser's frames, which come when the test has them come */
export function frames() {
  const waiting = new Map<number, () => void>();
  let count = 0;
  let time = 0;
  let pace = 0;
  vi.stubGlobal("requestAnimationFrame", (next: () => void) => {
    waiting.set((count += 1), next);
    return count;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => waiting.delete(id));
  vi.spyOn(performance, "now").mockImplementation(() => (time += pace));
  return {
    waiting: () => waiting.size,
    /** One frame, so many milliseconds later; in a `short` one a layout gets no further than a step */
    frame: (later = 16, short = false): void => {
      time += later;
      pace = short ? 100 : 0;
      const now = [...waiting.values()];
      waiting.clear();
      now.forEach((next) => next());
      pace = 0;
      flushSync();
    },
  };
}

/** Gives all elements a size, which none has in jsdom, and tells those who asked for it */
export function sizes({ width, height }: Seen["view"]) {
  const told = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly tell: () => void;
      constructor(tell: () => void) {
        this.tell = tell;
      }
      observe() {
        told.add(this.tell);
      }
      disconnect() {
        told.delete(this.tell);
      }
    },
  );
  const resize = (width: number, height: number): void => {
    const { prototype } = HTMLElement;
    vi.spyOn(prototype, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(prototype, "clientHeight", "get").mockReturnValue(height);
    told.forEach((tell) => tell());
  };
  resize(width, height);
  return resize;
}

const how = (still: boolean) => (still ? " at once" : "");

function noting(heard: string[]) {
  let ids: string[] = [];
  let last: Parameters<Drawing["show"]> | undefined;
  // Its own, as a drawing has: the layout moves the places it has given
  let places = new Map<string, Place>();
  let marks: Parameters<Drawing["mark"]> | undefined;
  let styled: Parameters<Drawing["show"]>[1] | undefined;
  let gestures: Parameters<Drawing["setGestures"]> | undefined;
  let covers = 0;
  let clickable = false;
  let restyled = 0;
  // As a drawing is before it is told anything
  let way: unknown = "plain";
  const listeners = new Set<() => void>();
  let given: string | undefined;
  let hearing: Parameters<Drawing["onPoint"]>[0] | undefined;
  let told: GraphNode | undefined;
  let lines: Parameters<Drawing["markLines"]> | undefined;
  let hearingLines: Parameters<Drawing["onPointLine"]>[0] | undefined;
  const spotOf = (id: string) =>
    ids.includes(id) ? places.get(id) : undefined;
  const note =
    (what: string) =>
    (...asked: unknown[]) =>
      void heard.push([what, ...asked].join(" "));
  const drawing: Drawing = {
    // Spread, so that the fake does not depend on the drawing's type having it
    ...{ setLabels: (now: unknown) => void (way = now) },
    show(...all) {
      const [data, styles, at] = (last = all);
      styled = styles;
      ids = data.nodes.map(({ id }) => id);
      places = new Map(at);
      heard.push(`show ${ids.join(" ")}`);
      listeners.forEach((listener) => listener());
    },
    restyle(styles) {
      styled = styles;
      restyled += 1;
    },
    ruler: () => ({
      ...{ width: (text) => 7 * text.length, height: 16.8, font: 14 },
    }),
    mark: (...now) => (marks = now),
    fit: () => void heard.push("fit"),
    jumpTo: note("jump to"),
    glideTo: note("glide to"),
    fitTo: (some, still) =>
      void heard.push(`fit ${some.join(" ")}${how(still)}`),
    zoom: (steps, still) => void heard.push(`zoom ${steps}${how(still)}`),
    pan: note("pan"),
    reveal: () => undefined,
    isSeen: () => true,
    spot: spotOf,
    spots: () => new Map(ids.map((id) => [id, places.get(id)!])),
    dots: () => [],
    corners: () => [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
    center: () => undefined,
    radius: () => 10,
    onDrawn(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    place(at, arrived, still) {
      places = new Map(at);
      heard.push(`place${arrived ? " arrived" : ""}${how(still)}`);
    },
    stay: () => void heard.push("stay"),
    put(id, { x, y }) {
      places.set(id, { x, y });
      heard.push(`put ${id} ${x} ${y}`);
    },
    setGestures: (...how) => (gestures = how),
    // Of the names alone, which this drawing has none of
    covered: () => void (covers += 1),
    current: () => undefined,
    markLines: (...now) => (lines = now),
    onPointLine(listener) {
      hearingLines = listener;
      return () => (hearingLines = undefined);
    },
    setClickableLines: (are) => void (clickable = are),
    point: (id) => (given = id),
    onPoint(listener) {
      hearing = listener;
      return () => {
        // As the drawing does it
        if (told) listener((told = undefined));
        hearing = undefined;
      };
    },
    picture: (of, options) =>
      Promise.resolve(
        new Blob([JSON.stringify({ of: [...of.keys()], ...options })]),
      ),
    destroy: () => void heard.push("destroy"),
  };
  return {
    drawing,
    spot: spotOf,
    /** The ids of the nodes of the data that the drawing was given last, in their order, whatever it knows them by */
    shown: () => ids,
    /** All that the drawing was told with the data last */
    showing: () => last!,
    /** The style of each node and edge that the drawing was given last, in the order of the data */
    styled: () => styled!,
    gestures: () => gestures,
    restyled: () => restyled,
    /** The node that the application points at from outside */
    given: () => given,
    /** How often it was told that something else lies over it */
    covers: () => covers,
    /** Whether it was told that lines can be clicked */
    clickable: () => clickable,
    /** The user points at a node of the data, or at none; answers whether anybody hears of it */
    point: (node?: GraphNode) => {
      told = hearing && node;
      hearing?.(node);
      return hearing !== undefined;
    },
    /** The ids of the chosen lines and of the pointed one, as the drawing was told them last */
    lines: () => lines,
    /** The user points at the line of an edge of the data, or at none */
    pointLine: (edge?: GraphEdge) => hearingLines?.(edge),
    /** The way of labels that the drawing was told last */
    way: () => way,
    /** The ids of the nodes that are marked so, and the numbers of the edges that are muted */
    marked: () => ({
      selected: [...marks![0]]
        .filter(([, { selected }]) => selected)
        .map(([id]) => id),
      muted: [...marks![0]].filter(([, { muted }]) => muted).map(([id]) => id),
      mutedEdges: marks![1].flatMap((muted, index) => (muted ? [index] : [])),
    }),
  };
}

type Props = Partial<GraphViewProps<GraphNode>>;

/** A browser in which every graph that is rendered next gets such a drawing */
export async function drawings(on?: Browser) {
  browser(on);
  const resize = sizes(on?.view ?? UNSEEN.view);
  const clock = frames();
  const heard: string[] = [];
  const made: (ReturnType<typeof noting> & { events: DrawingEvents })[] = [];
  const library = await import("../src/lib/drawing.ts");
  // The component loads these too, for which a loaded machine takes longer than `loaded` waits
  await import("../src/lib/sigma-parts.ts");
  // Where a test has a module of a layout fail (held-layouts.ts), it is for the component to meet
  await import("../src/lib/layout/positions.ts").catch(() => undefined);
  const create = vi
    .spyOn(library, "createDrawing")
    .mockImplementation((_, events) => {
      const one = { ...noting(heard), events };
      made.push(one);
      return one.drawing;
    });
  const now = () => made[made.length - 1];
  return {
    ...clock,
    /** The view has another size from now on */
    resize,
    create,
    made: () => made.length,
    /** What the drawing has been asked for since the last look */
    since: () => heard.splice(0),
    /** Does something and answers with what it had the drawing asked for */
    after: (act: () => void): string[] => {
      heard.length = 0;
      act();
      flushSync();
      return heard.splice(0);
    },
    events: () => now().events,
    spot: (id: string) => now().spot(id),
    shown: () => now().shown(),
    showing: () => now().showing(),
    styled: () => now().styled(),
    gestures: () => now().gestures(),
    /** How often the styles of what is drawn were gone through again */
    restyled: () => now().restyled(),
    marked: () => now().marked(),
    given: () => now().given(),
    covers: () => now().covers(),
    clickable: () => now().clickable(),
    point: (node?: GraphNode) => now().point(node),
    way: () => now().way(),
    lines: () => now().lines(),
    pointLine: (edge?: GraphEdge) => now().pointLine(edge),
    loaded: async (count = 1): Promise<void> => {
      await waitFor(() => {
        if (made.length < count) throw new Error("no drawing yet");
      });
      flushSync();
    },
  };
}

/** A graph whose drawing is still loading, under an overview map */
export async function loadingGraph(props: Props = {}, on?: Browser) {
  const stage = await drawings(on);
  const all = { nodes, edges, label: "Anatomy", layout: "grid", ...props };
  const view = render(MapHost, all as { nodes: GraphNode[] });
  const host = view.component as unknown as {
    graph(): Methods;
    set(more: Props): void;
  };
  return {
    ...stage,
    graph: host.graph(),
    /** The application changes its own state, which a handler may do */
    set: (more: Props) => host.set(more),
    change: (more: Props) => view.rerender(more),
    leave: () => view.unmount(),
  };
}

/** A graph that is drawn */
export async function drawnGraph(props?: Props, on?: Browser) {
  const it = await loadingGraph(props, on);
  await it.loaded();
  return it;
}
