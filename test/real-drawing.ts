// GraphView over the package's real drawing (src/lib/drawing.ts) and a fake of the drawing library under it
// (fake-sigma.ts), so that what moves the view is what the application and the user meet: methods, buttons, keys, the
// overview map and the pointer's events. jsdom has no WebGL2.
import { render, screen as page, waitFor } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { vi } from "vitest";
import type { GraphEdge, GraphNode, GraphViewProps } from "../src/lib/index.ts";
import type { Place } from "../src/lib/layout/place.ts";
import { browser, frames, sizes, type Browser } from "./drawn-graph.ts";
import { FakeSigma } from "./fake-sigma.ts";
import MapHost from "./MapHost.svelte";

// All that the drawing has made since the test began
let made: FakeSigma[] = [];
// One for all tests of a file: the drawing's class extends it, and takes it once
class Noted extends FakeSigma {
  constructor(...asked: ConstructorParameters<typeof FakeSigma>) {
    super(...asked);
    made.push(this);
  }
}

export const VIEW = { width: 1000, height: 600 };

// A canvas that takes all it is told, which the labels are written on
function canvases(slow: boolean): void {
  const takes: Record<string | symbol, unknown> = {
    measureText: (text: string) => ({ width: 7 * text.length }),
    getExtension: () => null,
  };
  const context: unknown = new Proxy(takes, {
    get: (own, name) => own[name] ?? (() => undefined),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((
    _: string,
    how?: WebGLContextAttributes,
  ) =>
    slow && how?.failIfMajorPerformanceCaveat
      ? null
      : context) as unknown as HTMLCanvasElement["getContext"]);
}

export type At = Readonly<Record<string, Place>>;
type Props = Partial<GraphViewProps<GraphNode>>;

const nodesOf = (at: At): GraphNode[] =>
  Object.keys(at).map((id) => ({ id, label: "" }));

/** A graph whose nodes stand where `at` says, by a layout of the application's own that answers at once */
export async function realGraph(at: At, props: Props = {}, on: Browser = {}) {
  browser(on);
  canvases(on.slow ?? false);
  // Which jsdom has not, and the labels wait for
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { addEventListener: () => 0, removeEventListener: () => 0 },
  });
  const resize = sizes(on.view ?? VIEW);
  const clock = frames();
  const places = new Map(Object.entries(at));
  const layout = ({ nodes }: { nodes: readonly { id: string }[] }) =>
    new Map(nodes.map(({ id }) => [id, places.get(id)!]));
  const edges: GraphEdge[] = [];
  const all = { nodes: nodesOf(at), edges, label: "Anatomy", layout };
  made = [];
  vi.spyOn(await import("sigma"), "default").mockImplementation(Noted as never);
  const view = render(MapHost, { ...all, ...props } as never);
  await waitFor(() => {
    if (made.length === 0) throw new Error("no drawing yet");
  });
  flushSync();
  const sigma = made[0];
  const graph = (
    view.component as unknown as {
      graph(): Record<"fit" | "relayout" | "zoomIn" | "zoomOut", () => void> & {
        flyTo(id: string): void;
        fitNodes(ids: readonly string[]): void;
      };
    }
  ).graph();

  // In a short frame a force layout gets one step further, by a clock that stands still in any other for ever
  const rest = (): void => {
    flushSync();
    for (let i = 0; clock.waiting() > 0 && i < 5000; i += 1)
      clock.frame(1000, true);
    if (clock.waiting() > 0) throw new Error("the graph does not settle");
  };
  /** Lets the nodes come to rest, and the view's glide to its end */
  const settle = (): void => {
    rest();
    if (sigma.target) sigma.set(sigma.target);
    sigma.target = undefined;
    sigma.refresh();
    flushSync();
  };
  const act = (what: () => void): void => {
    what();
    settle();
  };
  settle();
  if (sigma.graph.order !== Object.keys(at).length)
    throw new Error("the graph could not be drawn");

  /** Where each node that is drawn is on the screen */
  const spots = (): Record<string, Place> =>
    Object.fromEntries(
      sigma.graph.mapNodes((_: string, node: Place & { node: GraphNode }) => [
        node.node.id,
        sigma.graphToViewport(node),
      ]),
    );

  const original = (type: string) => new MouseEvent(type);
  const told = (x: number, y: number, type: string) => ({
    ...{ x, y, original: original(type) },
    sigmaDefaultPrevented: false,
    preventSigmaDefault: () => undefined,
  });
  return {
    ...clock,
    graph,
    sigma,
    resize,
    /** Lets the nodes come to rest, and leaves a glide of the view where it began */
    rest,
    settle,
    act,
    spots,
    /** The camera and the box of the library, by which all on the screen is where it is */
    seen: () => ({ ...sigma.state, box: sigma.box }),
    /** How often the view has set out on a glide */
    glides: () => sigma.glides,
    /** The graph has these nodes from now on. Those there were keep their objects */
    data(more: At, extra: Props = {}): Promise<void> {
      for (const [id, place] of Object.entries(more)) places.set(id, place);
      const rerendered = view.rerender({
        nodes: nodesOf(more),
        ...extra,
      } as never);
      return rerendered.then(() => flushSync());
    },
    async change(more: At, extra?: Props): Promise<void> {
      await this.data(more, extra);
      settle();
    },
    show: (showNode: (node: GraphNode) => boolean) =>
      view.rerender({ showNode } as never).then(settle),
    // The pointer, as the library tells of it
    drag(dx: number, dy: number): void {
      sigma.events.emit("downStage", {
        event: told(20, 20, "mousedown"),
      });
      sigma.mouse.emit("mousedown", told(20, 20, "mousedown"));
      sigma.mouse.emit("mousemovebody", told(20 + dx, 20 + dy, "mousemove"));
      const { ratio, x, y } = sigma.state;
      sigma.set({ x: x - (dx / 500) * ratio, y: y + (dy / 500) * ratio });
      sigma.mouse.emit("mouseup", told(20 + dx, 20 + dy, "mouseup"));
      settle();
    },
    /** A node is taken elsewhere, so many pixels away */
    dragNode(id: string, dx: number, dy: number): void {
      const node = sigma.graph.findNode((_, drawn) => drawn.node.id === id);
      const from = spots()[id];
      const at = (x: number, y: number, type: string) => ({
        ...{ node, event: told(x, y, type) },
        preventSigmaDefault: () => undefined,
      });
      sigma.events.emit("downNode", at(from.x, from.y, "mousedown"));
      sigma.mouse.emit("mousedown", told(from.x, from.y, "mousedown"));
      const [x, y] = [from.x + dx, from.y + dy];
      sigma.events.emit("nodeDragStart", at(from.x, from.y, "mousemove"));
      sigma.events.emit("nodeDrag", at(x, y, "mousemove"));
      sigma.events.emit("nodeDragEnd", at(x, y, "mouseup"));
      sigma.mouse.emit("mouseup", told(x, y, "mouseup"));
      settle();
    },
    /** A press and release on a node, which does not move */
    click(id: string): void {
      const key = sigma.graph.findNode((_, drawn) => drawn.node.id === id);
      const { x, y } = spots()[id];
      const at = () => ({ node: key, event: told(x, y, "mousedown") });
      sigma.events.emit("downNode", at());
      sigma.mouse.emit("mousedown", told(x, y, "mousedown"));
      sigma.mouse.emit("mouseup", told(x, y, "mouseup"));
      sigma.events.emit("clickNode", at());
      settle();
    },
    wheel(factor: number): void {
      sigma.mouse.emit("wheel", {
        ...told(500, 300, "wheel"),
        original: new WheelEvent("wheel", { deltaY: factor }),
      });
      sigma.set({ ratio: sigma.state.ratio * factor });
      settle();
    },
    doubleClick(): void {
      sigma.events.emit("doubleClickStage", {
        event: told(500, 300, "dblclick"),
        preventSigmaDefault: () => undefined,
      });
      sigma.set({ ratio: sigma.state.ratio / 2 });
      settle();
    },
    pinch(): void {
      const fingers = (apart: number) => [
        { x: 500 - apart, y: 300 },
        { x: 500 + apart, y: 300 },
      ];
      sigma.touch.emit("touchmove", {
        touches: fingers(100),
        previousTouches: fingers(50),
        original: { type: "touchmove", touches: [{}, {}] },
        sigmaDefaultPrevented: false,
        preventSigmaDefault: () => undefined,
      });
      settle();
    },
    lose: () => act(() => sigma.events.emit("webglContextLost")),
    restore: () => act(() => sigma.events.emit("webglContextRestored")),
    button: (name: string) => page.getByRole("button", { name }),
    /** The overview map, which is painted */
    map: () => document.querySelector<HTMLElement>(".skg-minimap")!,
  };
}

export type Real = Awaited<ReturnType<typeof realGraph>>;

/** The corners of a graph of 400 by 300, which a view of 1000 by 600 shows about 1.8 pixels to a unit */
export const SQUARE: At = {
  a: { x: 0, y: 0 },
  b: { x: 400, y: 0 },
  c: { x: 0, y: 300 },
  d: { x: 400, y: 300 },
};
/** The same and one node far beyond what is in view */
export const FAR: At = { ...SQUARE, far: { x: 2000, y: 1500 } };

const corners = (part: number, name: string): At => ({
  [`${name}1`]: { x: -1000 * part, y: -600 * part },
  [`${name}2`]: { x: 1000 * part, y: -600 * part },
  [`${name}3`]: { x: -1000 * part, y: 600 * part },
  [`${name}4`]: { x: 1000 * part, y: 600 * part },
});
/** A graph around one that is `part` as long and as high, in its middle */
export const around = (part: number): At => ({
  ...corners(1, "outer"),
  ...corners(part, "inner"),
});
/** The one in the middle alone */
export const inner = (part: number): At => corners(part, "inner");

/** The nodes of `before` that are not where they were on the screen, to half a pixel */
export const moved = (
  before: Record<string, Place>,
  now: Record<string, Place>,
): string[] =>
  Object.keys(before).filter(
    (id) =>
      now[id] !== undefined &&
      Math.hypot(now[id].x - before[id].x, now[id].y - before[id].y) > 0.5,
  );

/** The nodes that are not where `fit()` has them: none where the view shows the whole */
export function offWhole({ spots, act, graph }: Real): string[] {
  const now = spots();
  act(() => graph.fit());
  return moved(now, spots());
}
