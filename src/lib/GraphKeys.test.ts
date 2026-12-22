// The button over the current node, over a drawing that only says where its nodes are: jsdom has no other. With a real
// one: site/browser/keyboard.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet, flushSync } from "svelte";
import { beforeEach, expect, test, vi } from "vitest";
import type { Drawing } from "./drawing.ts";
import GraphKeys from "./GraphKeys.svelte";
import { DEFAULT_MESSAGES } from "./messages.ts";
import type { GraphNode } from "./types.ts";

// a b c side by side, in pixels
const NODES: GraphNode[] = ["a", "b", "c"].map((id) => ({ id, label: id }));
const SPOTS = new Map(
  NODES.map(({ id }, i) => [id, { x: 100 * i, y: 50 }] as const),
);

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});

function shown(props: { nodes?: GraphNode[]; selected?: string[] } = {}) {
  const heard: string[] = [];
  let drawn = () => {};
  let nodes = props.nodes ?? NODES;
  const spot = (id: string) =>
    nodes.some((node) => node.id === id) ? SPOTS.get(id) : undefined;
  const drawing = {
    spot,
    spots: () => new Map(nodes.map(({ id }) => [id, SPOTS.get(id)!])),
    radius: () => 10,
    reveal: () => undefined,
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
    clicks: {
      click: ({ id }, { additive }) =>
        void heard.push(`click ${id}${additive ? " additive" : ""}`),
      dblclick: ({ id }) => heard.push(`double ${id}`) > 0,
    },
    onzoom: (steps) => heard.push(`zoom ${steps}`),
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
    draw,
    button: () => screen.getByRole("button"),
    press: (node?: GraphNode) => {
      (view.component as { press(node?: GraphNode): void }).press(node);
      flushSync();
    },
    show: async (now: GraphNode[]) => {
      nodes = now;
      await view.rerender({ nodes: now });
      draw();
    },
  };
}

test("each key does what it means, on the current node", async () => {
  const { heard, button } = shown({ selected: ["b"] });
  button().focus();
  for (const key of ["ArrowRight", " ", "Enter", "+", "0"])
    await fireEvent.keyDown(button(), { key });
  await fireEvent.keyDown(button(), { key: "ArrowUp", shiftKey: true });
  await fireEvent.keyDown(button(), { key: " ", ctrlKey: true });
  expect(heard).toEqual([
    "current b",
    "current c",
    "click c",
    "double c",
    "zoom 1",
    "whole",
    "pan 0 0.25",
    "click c additive",
  ]);
});

test("Space and Enter that are held act once, an arrow with each repeat", async () => {
  const { heard, button } = shown();
  button().focus();
  for (const key of [" ", "Enter", "ArrowRight", "ArrowRight"])
    await fireEvent.keyDown(button(), { key, repeat: true });
  expect(heard).toEqual(["current a", "current b", "current c"]);
});

test("a click by assistive technology is a click, but the browser's own for a key is none", async () => {
  const { heard, button } = shown();
  button().click();
  expect(heard).toEqual(["click a"]);
  await fireEvent.keyDown(button(), { key: "Enter", shiftKey: true });
  button().click();
  expect(heard).toEqual(["click a"]);
  await fireEvent.keyUp(button(), { key: "Enter", shiftKey: true });
  // Kept from the browser, which clicks at the end of the key
  expect(await fireEvent.keyUp(button(), { key: " " })).toBe(false);
  button().click();
  expect(heard).toEqual(["click a", "click a"]);
});

test("a press tells of a node once, whether the focus comes with it or was there", () => {
  const { heard, press, button } = shown();
  press(NODES[1]);
  expect(document.activeElement).toBe(button());
  press(NODES[1]);
  press();
  press(NODES[2]);
  expect(heard).toEqual(["current b", "current c"]);
});

test("a current node that goes gives way to the nearest one, and the focus stays", async () => {
  const { heard, press, button, show } = shown();
  press(NODES[2]);
  const before = button();
  await show(NODES.slice(0, 2));
  expect(button()).toBe(before);
  expect(document.activeElement).toBe(before);
  expect(button().getAttribute("aria-label")).toBe("b");
  expect(heard).toEqual(["current c", "current b"]);
});

test("without a node there is neither button nor application, and they come back with the nodes", async () => {
  const { show } = shown();
  await show([]);
  expect(screen.queryByRole("application")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  await show(NODES);
  expect(screen.getByRole("application")).toBeTruthy();
  expect(screen.getByRole("button")).toBeTruthy();
});

test("a node whose label is missing in unchecked data has a name for its button", () => {
  const { button } = shown({
    nodes: [{ id: "a", label: null as unknown as string }],
  });
  expect(button().getAttribute("aria-label")).toBe("Node without a label");
});
