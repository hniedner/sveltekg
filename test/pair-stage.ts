// What the tests of colours for light and dark share: a page whose drawing has a ground that changes, and what the real
// drawing (src/lib/drawing.ts) then has the library paint. jsdom has no stylesheets to tell of and no WebGL2.
import { tick } from "svelte";
import { flushSync } from "svelte";
import { vi } from "vitest";
import type { GraphViewProps } from "../src/lib/index.ts";
import type { GraphNode } from "../src/lib/types.ts";
import { realGraph, type At } from "./real-drawing.ts";
import { channels } from "./rules-stage.ts";

/** The colours of the names and of the drawing, as a browser computes them */
export interface Ground {
  readonly names: string;
  readonly drawing: string;
}
export const LIGHT: Ground = {
  names: "rgb(31, 41, 55)",
  drawing: "rgb(255, 255, 255)",
};
export const DARK: Ground = {
  names: "rgb(255, 255, 255)",
  drawing: "rgb(24, 24, 24)",
};
export const CLEAR = "rgba(0, 0, 0, 0)";

// The browser's own, taken before any test has spied on it
const computed = window.getComputedStyle.bind(window);

/** Gives every element these colours. What it returns gives them others, of which the elements hear */
export function grounded(start: Ground): (next: Ground) => void {
  let [before, now] = [start, start];
  let isRunning = false;
  // As a browser computes it: while a transition runs, what has one is still as it was
  const seenBy = (element: Element) =>
    isRunning && /\dms/.test((element as HTMLElement).style.transition)
      ? before
      : now;
  const given: Record<string, (element: Element) => string> = {
    color: (element) => seenBy(element).names,
    backgroundColor: (element) => seenBy(element).drawing,
    "background-color": (element) => seenBy(element).drawing,
    fontSize: () => "16px",
    fontFamily: () => "serif",
  };
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    (element, pseudo) =>
      new Proxy(computed(element, pseudo), {
        get(own, name) {
          if (typeof name === "string" && Object.hasOwn(given, name))
            return given[name](element);
          if (name === "getPropertyValue")
            return (property: string) =>
              given[property]?.(element) ?? own.getPropertyValue(property);
          const value: unknown = Reflect.get(own, name);
          return typeof value === "function"
            ? (value.bind(own) as unknown)
            : value;
        },
      }),
  );
  return (next) => {
    [before, now] = [now, next];
    isRunning = true;
    for (const element of document.querySelectorAll("*"))
      element.dispatchEvent(new Event("transitionrun"));
    isRunning = false;
  };
}

/** A colour as #rrggbb, with its transparency where it has one, however it is written */
export function hex(color: unknown): string {
  if (typeof color !== "string") return `no colour: ${JSON.stringify(color)}`;
  const [red, green, blue, alpha] = channels(color);
  const two = (channel: number) =>
    Math.round(channel).toString(16).padStart(2, "0");
  const solid = `#${two(red)}${two(green)}${two(blue)}`;
  return alpha === 1 ? solid : solid + two(alpha * 255);
}

type Paint<State> = (drawn: unknown, state: State) => unknown;
interface Paints {
  readonly nodes: Record<"color" | "borderColor", Paint<object>>;
  readonly edges: Record<"color", Paint<object>>;
}

export type Props = Partial<GraphViewProps<GraphNode>>;

/** A graph over the real drawing, on a ground, with what is painted of it */
export async function pairGraph(at: At, props: Props, ground: Ground) {
  const turn = grounded(ground);
  const drawn = await realGraph(at, props);
  const { sigma } = drawn;
  // As the library does: it draws again, and tells of it
  let isDrawing = false;
  sigma.scheduleRender = () => {
    if (isDrawing) return sigma;
    isDrawing = true;
    sigma.refresh();
    isDrawing = false;
    return sigma;
  };
  // All canvases of this stage have one context: the labels' pills and the overview map's dots are filled on it
  const context = document
    .createElement("canvas")
    .getContext("2d") as unknown as { fillStyle: string; fill(): void };
  const fills: string[] = [];
  context.fill = () => void fills.push(context.fillStyle);
  const paints = sigma.styles as Paints;
  const nodes = (field: "color" | "borderColor", state: object = {}) =>
    Object.fromEntries(
      sigma.graph.mapNodes((key: string, data: { node: GraphNode }) => [
        data.node.id,
        hex(
          paints.nodes[field](data, { ...sigma.getNodeState(key), ...state }),
        ),
      ]),
    ) as Record<string, string>;
  const edges = (state: object = {}): string[] =>
    sigma.graph.mapEdges((_: string, data: unknown) =>
      hex(
        paints.edges.color(data, {
          ...{ isHovered: false, muted: false },
          ...state,
        }),
      ),
    );
  return {
    ...drawn,
    nodes,
    edges,
    /** What has been filled since the last look */
    fills: (): string[] => [...new Set(fills.splice(0).map(hex))],
    /** The page or a token changes, and the browser's frames go by */
    async turn(next: Ground): Promise<void> {
      // As the library does, which draws again after a graph that was changed, also while it was drawing
      let isChanged = false;
      const changed = () => void (isChanged = true);
      const kinds = [
        ...["nodeAttributesUpdated", "eachNodeAttributesUpdated"],
        ...["edgeAttributesUpdated", "eachEdgeAttributesUpdated"],
      ] as const;
      for (const kind of kinds) sigma.graph.on(kind, changed);
      turn(next);
      flushSync();
      await tick();
      drawn.rest();
      if (isChanged) sigma.refresh();
      for (const kind of kinds) sigma.graph.off(kind, changed);
    },
  };
}
