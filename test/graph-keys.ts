// The button over the current node, over a drawing that only says where its nodes are: jsdom has no other
import { render, screen } from "@testing-library/svelte";
import { createRawSnippet, flushSync } from "svelte";
import type { Drawing } from "../src/lib/drawing.ts";
import GraphKeys from "../src/lib/GraphKeys.svelte";
import type { Place } from "../src/lib/layout/place.ts";
import { DEFAULT_MESSAGES } from "../src/lib/messages.ts";
import type { GraphNode } from "../src/lib/types.ts";

/** a b c side by side, in pixels */
export const NODES: GraphNode[] = ["a", "b", "c"].map((id) => ({
  id,
  label: id,
}));
export const SPOTS = new Map(
  NODES.map(({ id }, i) => [id, { x: 100 * i, y: 50 }] as const),
);

export function shown(
  props: {
    nodes?: GraphNode[];
    selected?: string[];
    arranging?: boolean;
    menu?: false;
    /** Nobody listens to a double click */
    undoubled?: true;
    at?: Record<string, Place>;
    radius?: number;
    still?: boolean;
  } = {},
) {
  const heard: string[] = [];
  // What is handed over with each double click
  const doubled: unknown[][] = [];
  let labelled: string | undefined;
  let drawn = () => {};
  let nodes = props.nodes ?? NODES;
  let moved = new Map<string, Place>(
    props.at ? Object.entries(props.at) : SPOTS,
  );
  // The nodes that the view was moved to, and whether at once
  const revealed: unknown[][] = [];
  const spot = (id: string) =>
    nodes.some((node) => node.id === id) ? moved.get(id) : undefined;
  const drawing = {
    spot,
    spots: () => new Map(nodes.map(({ id }) => [id, moved.get(id)!])),
    radius: () => props.radius ?? 10,
    current: (id?: string) => (labelled = id),
    isSeen: (id: string) => (spot(id)?.x ?? -1) >= 0,
    reveal: (...how: unknown[]) => revealed.push(how),
    pan: (x: number, y: number) => heard.push(`pan ${x} ${y}`),
    onDrawn: (listener: () => void) => {
      drawn = listener;
      return () => (drawn = () => {});
    },
  } as unknown as Drawing;
  const view = render(GraphKeys, {
    label: "Anatomy",
    words: DEFAULT_MESSAGES,
    drawing,
    nodes,
    selected: props.selected,
    arranging: props.arranging ?? false,
    clicks: {
      click: ({ id }, { additive }) =>
        void heard.push(`click ${id}${additive ? " additive" : ""}`),
      dblclick: (node: GraphNode, ...how: unknown[]) => {
        doubled.push([node, ...how]);
        if (props.undoubled) return false;
        return heard.push(`double ${node.id}`) > 0;
      },
    },
    onzoom: (steps) => heard.push(`zoom ${steps}`),
    isStill: () => props.still ?? false,
    onmenu:
      props.menu === false
        ? undefined
        : ({ id }, { x, y }) => heard.push(`menu ${id} ${x} ${y}`),
    onwhole: () => heard.push("whole"),
    oncurrent: ({ id }) => heard.push(`current ${id}`),
    children: createRawSnippet(() => ({ render: () => "<i></i>" })),
  });
  const draw = () => {
    drawn();
    flushSync();
  };
  draw();
  return {
    heard,
    doubled,
    revealed,
    /** The node whose label the drawing is told to keep */
    labelled: () => labelled,
    draw,
    button: () => screen.getByRole("button"),
    press: (node?: GraphNode) => {
      (view.component as { press(node?: GraphNode): void }).press(node);
      flushSync();
    },
    /** The nodes are elsewhere, and nothing is drawn yet */
    move: (at: Record<string, Place>) => (moved = new Map(Object.entries(at))),
    /** The notice comes */
    arrange: () => view.rerender({ arranging: true }),
    /** The notice goes: the graph is at its places by now */
    arranged: async (at: Record<string, Place>) => {
      moved = new Map(Object.entries(at));
      await view.rerender({ arranging: false });
    },
    /** The application's data have changed, and nothing is drawn yet */
    pass: (now: GraphNode[]) => view.rerender({ nodes: now }),
    show: async (now: GraphNode[]) => {
      nodes = now;
      await view.rerender({ nodes: now });
      draw();
    },
  };
}
