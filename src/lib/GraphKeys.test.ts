// The button over the current node, over a drawing that only says where its nodes are: jsdom has no other. With a real
// one: site/browser/keyboard.spec.ts
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet, flushSync } from "svelte";
import { beforeEach, expect, test, vi } from "vitest";
import type { Drawing } from "./drawing.ts";
import GraphKeys from "./GraphKeys.svelte";
import type { Place } from "./layout/place.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import type { GraphNode } from "./types.ts";

// a b c side by side, in pixels
const NODES: GraphNode[] = ["a", "b", "c"].map((id) => ({ id, label: id }));
const SPOTS = new Map(
  NODES.map(({ id }, i) => [id, { x: 100 * i, y: 50 }] as const),
);

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});

function shown(
  props: {
    nodes?: GraphNode[];
    selected?: string[];
    arranging?: boolean;
    menu?: false;
  } = {},
) {
  const heard: string[] = [];
  // What is handed over with each double click
  const doubled: unknown[][] = [];
  let labelled: string | undefined;
  let drawn = () => {};
  let nodes = props.nodes ?? NODES;
  let moved: Map<string, Place> = SPOTS;
  const spot = (id: string) =>
    nodes.some((node) => node.id === id) ? moved.get(id) : undefined;
  const drawing = {
    spot,
    spots: () => new Map(nodes.map(({ id }) => [id, moved.get(id)!])),
    radius: () => 10,
    current: (id?: string) => (labelled = id),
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
    arranging: props.arranging ?? false,
    clicks: {
      click: ({ id }, { additive }) =>
        void heard.push(`click ${id}${additive ? " additive" : ""}`),
      dblclick: (node: GraphNode, ...how: unknown[]) => {
        doubled.push([node, ...how]);
        return heard.push(`double ${node.id}`) > 0;
      },
    },
    onzoom: (steps) => heard.push(`zoom ${steps}`),
    isStill: () => false,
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
    /** The node whose label the drawing is told to keep */
    labelled: () => labelled,
    draw,
    button: () => screen.getByRole("button"),
    press: (node?: GraphNode) => {
      (view.component as { press(node?: GraphNode): void }).press(node);
      flushSync();
    },
    /** The notice comes */
    arrange: () => view.rerender({ arranging: true }),
    /** The notice goes: the graph is at its places by now */
    arranged: async (at: Record<string, Place>) => {
      moved = new Map(Object.entries(at));
      await view.rerender({ arranging: false });
      draw();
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

test("Enter tells of the double click as of a click without a key that adds", async () => {
  const { doubled, button } = shown();
  button().focus();
  await fireEvent.keyDown(button(), { key: "Enter" });
  expect(doubled).toEqual([[NODES[0], { additive: false }]]);
});

test("the drawing keeps the label of the node the keyboard is on, until the focus leaves", async () => {
  const { labelled, button } = shown();
  // Where the focus would arrive is no current node yet
  expect(labelled()).toBeUndefined();
  button().focus();
  flushSync();
  expect(labelled()).toBe("a");
  await fireEvent.keyDown(button(), { key: "ArrowRight" });
  expect(labelled()).toBe("b");
  button().blur();
  flushSync();
  expect(labelled()).toBeUndefined();
});

test("while the graph is arranged out of sight the keys zoom and show it whole, and act on no node; the focus arrives when it is there", async () => {
  const { heard, button, arranged } = shown({ arranging: true });
  button().focus();
  for (const key of ["ArrowRight", " ", "Enter", "+", "0"])
    await fireEvent.keyDown(button(), { key });
  await fireEvent.keyDown(button(), { key: "ArrowUp", shiftKey: true });
  expect(heard).toEqual(["zoom 1", "whole"]);
  // By now the last node is in the middle, where the first was
  const last = NODES.at(-1)!.id;
  await arranged({
    ...Object.fromEntries(
      NODES.map(({ id }, i) => [id, { x: 900 + 50 * i, y: 900 }]),
    ),
    [last]: { x: 0, y: 0 },
  });
  expect(heard).toEqual(["zoom 1", "whole", `current ${last}`]);
});

test("the focus that comes back while the graph is arranged out of sight arrives when it is there, once, unless it has left again", async () => {
  const { heard, button, arrange, arranged } = shown({ selected: ["b"] });
  button().focus();
  button().blur();
  expect(heard).toEqual(["current b"]);
  await arrange();
  button().focus();
  expect(heard).toEqual(["current b"]);
  await arranged(Object.fromEntries(SPOTS));
  expect(heard).toEqual(["current b", "current b"]);
  button().blur();
  await arrange();
  button().focus();
  button().blur();
  await arranged(Object.fromEntries(SPOTS));
  expect(heard).toEqual(["current b", "current b"]);
});

test.each(["before", "after"])(
  "the focus that came while the graph is arranged out of sight arrives also where the window loses it and has it back %s the graph is there",
  async (when) => {
    const { heard, button, arranged } = shown({ arranging: true });
    button().focus();
    // As a browser does for the window: the button is still the page's active element
    await fireEvent.blur(button());
    if (when === "after") await arranged(Object.fromEntries(SPOTS));
    expect(heard).toEqual([]);
    await fireEvent.focus(button());
    if (when === "before") await arranged(Object.fromEntries(SPOTS));
    expect(heard).toEqual(["current a"]);
  },
);

const CONTEXT = { key: "ContextMenu" };
test("the menu key and Shift+F10 ask for the node's menu once, at the middle of the button, whether or not the browser sends an event as well", async () => {
  const { heard, button } = shown();
  button().focus();
  vi.spyOn(button(), "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 20, 30, 40),
  );
  heard.length = 0;
  for (const key of [CONTEXT, { key: "F10", shiftKey: true }]) {
    expect(await fireEvent.keyDown(button(), key)).toBe(false);
    expect(await fireEvent.contextMenu(button())).toBe(false);
  }
  expect(heard).toEqual(["menu a 25 40", "menu a 25 40"]);
  await fireEvent.keyDown(button(), { ...CONTEXT, repeat: true });
  expect(heard).toHaveLength(2);
  // Without a key, as assistive technology may ask
  await fireEvent.keyDown(button(), { key: "Escape" });
  await fireEvent.contextMenu(button());
  expect(heard).toHaveLength(3);
});

test("the description names the keys for a menu only where the application listens to them", () => {
  shown();
  const words = () =>
    screen.getByRole("application").getAttribute("aria-describedby")!;
  const text = () => document.getElementById(words())!.textContent;
  expect(text()).toContain(DEFAULT_MESSAGES.menuKeys);
  cleanup();
  shown({ menu: false });
  expect(text()).not.toContain(DEFAULT_MESSAGES.menuKeys);
});

test("without a listener for menus, and while the graph is out of sight, no key asks for one", async () => {
  const none = shown({ menu: false });
  none.button().focus();
  none.heard.length = 0;
  expect(await fireEvent.keyDown(none.button(), CONTEXT)).toBe(true);
  expect(await fireEvent.contextMenu(none.button())).toBe(true);
  expect(none.heard).toEqual([]);
  cleanup();
  const hidden = shown({ arranging: true });
  hidden.button().focus();
  await fireEvent.keyDown(hidden.button(), CONTEXT);
  await fireEvent.contextMenu(hidden.button());
  expect(hidden.heard).toEqual([]);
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

// The browser takes the focus from the element and gives it back; the element stays the active one
test("coming back to the window is no arrival: nothing is told, and no ring shows after a press", async () => {
  const { heard, press, button } = shown();
  press(NODES[1]);
  await fireEvent.blur(button());
  await fireEvent.focus(button());
  expect(heard).toEqual(["current b"]);
  expect(button().classList.contains("skg-ring")).toBe(false);
  // A real arrival is one again
  button().blur();
  button().focus();
  flushSync();
  expect(heard).toEqual(["current b", "current b"]);
  expect(button().classList.contains("skg-ring")).toBe(true);
});

test("while the drawing still holds a node that is gone, Space does not click it", async () => {
  const { heard, press, button, pass } = shown();
  press(NODES[2]);
  await pass(NODES.slice(0, 2));
  await fireEvent.keyDown(button(), { key: " " });
  expect(heard).toEqual(["current c"]);
});

test("the focus stays on the button when the old graph is drawn once more after its node is gone", async () => {
  const { heard, press, button, pass, draw } = shown();
  press(NODES[2]);
  await pass(NODES.slice(0, 2));
  draw();
  expect(document.activeElement).toBe(button());
  expect(heard).toEqual(["current c", "current b"]);
});

test("a click by assistive technology counts while its own keys are held", async () => {
  const { heard, button } = shown();
  await fireEvent.keyDown(button(), { key: "Control", ctrlKey: true });
  await fireEvent.keyDown(button(), {
    key: "Alt",
    ctrlKey: true,
    altKey: true,
  });
  button().click();
  expect(heard).toEqual(["click a"]);
});

// jsdom's window never loses the focus: the element is told so, and stays the active one
test("a node that gives way while the window is away is told of on return, without a ring after a press", async () => {
  const { heard, press, button, show } = shown();
  press(NODES[2]);
  await fireEvent.blur(button());
  const matches = vi.spyOn(button(), "matches").mockReturnValue(false);
  await show(NODES.slice(0, 2));
  matches.mockRestore();
  expect(heard).toEqual(["current c"]);
  await fireEvent.focus(button());
  expect(heard).toEqual(["current c", "current b"]);
  expect(button().classList.contains("skg-ring")).toBe(false);
});

test("the focus that comes from another element is an arrival, also when the window was away in between", async () => {
  const { heard, press, button } = shown();
  press(NODES[1]);
  await fireEvent.blur(button());
  await fireEvent.focus(button(), { relatedTarget: document.body });
  expect(heard).toEqual(["current b", "current b"]);
  expect(button().classList.contains("skg-ring")).toBe(true);
});
