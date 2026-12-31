// The button over the current node, over a drawing that only says where its nodes are: jsdom has no other. With a real
// one: site/browser/keyboard.spec.ts
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test, vi } from "vitest";
import { NODES, SPOTS, shown } from "../../test/graph-keys.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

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

test("the focus does not arrive at a selected node that the drawing does not have yet", () => {
  const { heard, button } = shown({
    nodes: [...NODES, { id: "late", label: "Late" }],
    ...{ selected: ["late", "b"], at: Object.fromEntries(SPOTS) },
  });
  button().focus();
  expect(heard).toEqual(["current b"]);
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
  await fireEvent.keyDown(button(), { key: " " });
  button().click();
  expect(heard).toEqual(["click a", "click a", "click a"]);
  // The end of any other key is the browser's
  expect(await fireEvent.keyUp(button(), { key: "Tab" })).toBe(true);
});

test("Enter is a click where nobody listens to a double click", async () => {
  const { heard, button } = shown({ undoubled: true });
  button().focus();
  await fireEvent.keyDown(button(), { key: "Enter" });
  expect(heard).toEqual(["current a", "click a"]);
});

test("each arrow leads to the node that lies that way on the screen, whose y grows downwards, and beyond the last one nowhere", async () => {
  const ids = ["middle", "up", "down", "left", "right"];
  const { heard, button } = shown({
    nodes: ids.map((id) => ({ id, label: id })),
    selected: ["middle"],
    at: {
      middle: { x: 50, y: 50 },
      up: { x: 50, y: 0 },
      down: { x: 50, y: 100 },
      left: { x: 0, y: 50 },
      right: { x: 100, y: 50 },
    },
  });
  button().focus();
  for (const [key, there, back] of [
    ["ArrowUp", "up", "ArrowDown"],
    ["ArrowDown", "down", "ArrowUp"],
    ["ArrowLeft", "left", "ArrowRight"],
    ["ArrowRight", "right", "ArrowLeft"],
  ]) {
    heard.length = 0;
    await fireEvent.keyDown(button(), { key });
    // Kept from the page, which would scroll
    expect(await fireEvent.keyDown(button(), { key })).toBe(false);
    expect(button().getAttribute("aria-label")).toBe(there);
    await fireEvent.keyDown(button(), { key: back });
    expect(heard).toEqual([`current ${there}`, "current middle"]);
  }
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

test("without a node nothing has the name or the keys of the graph, before that is drawn too, and a press beside them does nothing", async () => {
  const { heard, press, pass, draw } = shown();
  expect(screen.getByRole("application", { name: "Anatomy" })).toBeTruthy();
  await pass([]);
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.querySelector("[aria-label], [aria-describedby]")).toBeNull();
  expect(document.body.textContent).not.toContain(DEFAULT_MESSAGES.keys);
  // One that the drawing still holds
  press(NODES[1]);
  draw();
  press();
  expect(heard).toEqual([]);
});

test("a press on the first of new nodes makes it the current one", async () => {
  const { press, button, show, pass } = shown();
  await show([]);
  await pass(NODES);
  press(NODES[2]);
  expect(button().getAttribute("aria-label")).toBe("c");
});

test("when all nodes were gone, the focus arrives anew at the next ones", async () => {
  const { heard, labelled, button, show } = shown({ selected: ["b"] });
  button().focus();
  await fireEvent.keyDown(button(), { key: "ArrowRight" });
  expect(labelled()).toBe("c");
  await show([]);
  await show(NODES);
  expect(button().getAttribute("aria-label")).toBe("b");
  // Until it does nothing is told, and no node keeps its label for it
  expect(heard).toEqual(["current b", "current c"]);
  expect(labelled()).toBeUndefined();
  button().focus();
  expect(heard).toEqual(["current b", "current c", "current b"]);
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

test.each([" ", "Enter", "ContextMenu"])(
  "while the drawing still holds a node that is gone, the key %j does nothing with it",
  async (key) => {
    const { heard, press, button, pass } = shown();
    press(NODES[2]);
    await pass(NODES.slice(0, 2));
    await fireEvent.keyDown(button(), { key });
    expect(heard).toEqual(["current c"]);
  },
);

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

test("an arrow leads nowhere beyond the last node, also with a node whose id is empty", async () => {
  const nodes = ["", "b", "c"].map((id) => ({ id, label: `Node ${id}` }));
  const at = {
    "": { x: 0, y: 50 },
    b: { x: 100, y: 50 },
    c: { x: 200, y: 50 },
  };
  const { heard, button } = shown({ nodes, at, selected: ["c"] });
  button().focus();
  await fireEvent.keyDown(button(), { key: "ArrowRight" });
  expect(heard).toEqual(["current c"]);
  await fireEvent.keyDown(button(), { key: "ArrowLeft" });
  expect(heard).toEqual(["current c", "current b"]);
});
