// What the user has under the pointer or the focus stays that when the data or the items change: nothing else is chosen.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { expect, test, vi } from "vitest";
import StateTextHost from "../../test/StateTextHost.svelte";
import { shown } from "../../test/graph-keys.ts";
import { edges, nodes } from "../../test/drawn-graph.ts";
import { Keys, toGraph } from "./graph.ts";
import { edgeUnder, nodeUnder } from "./pressed.ts";
import GraphText from "./GraphText.svelte";
import { GraphLegend, GraphMenu, GraphSearch, GraphView } from "./index.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import { resolveStyles } from "./style.ts";

const focused = () => document.activeElement?.textContent.trim();
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement!, { key });

/** A key that was pressed at that time, whenever the page comes to it */
function pressAt(key: string, when: number) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true });
  Object.defineProperty(event, "timeStamp", { value: when });
  return fireEvent(document.activeElement!, event);
}

/** The page has shown a picture since */
const pictured = async () => {
  for (let i = 0; i < 5; i += 1)
    await new Promise((done) => requestAnimationFrame(done));
};

function menu(...labels: string[]) {
  const chosen: string[] = [];
  const items = (of: string[]) =>
    of.map((label) => ({ label, onselect: () => void chosen.push(label) }));
  const view = render(GraphMenu, {
    at: { x: 0, y: 0 },
    items: items(labels),
    label: "Heart",
    onclose: () => undefined,
  });
  return {
    chosen,
    change: (...now: string[]) => view.rerender({ items: items(now) }),
    item: (name: string) => screen.getByRole("menuitem", { name }),
  };
}

test.each([
  ["before it", ["Open", "Delete", "Rename"]],
  ["and is the first by now", ["Rename", "Delete", "Open"]],
  ["with the others the other way round", ["Delete", "Rename", "Open"]],
])(
  "an item that has the focus keeps it when another comes %s, and Enter chooses it",
  async (_, now) => {
    const { chosen, change } = menu("Open", "Rename", "Delete");
    await press("ArrowDown");
    expect(focused()).toBe("Rename");
    await change(...now);
    expect(focused()).toBe("Rename");
    await press("Enter");
    expect(chosen).toEqual(["Rename"]);
  },
);

test("where the item that has the focus goes, Enter chooses no other, and the arrows go on", async () => {
  const { chosen, change } = menu("Open", "Rename", "Delete");
  await press("ArrowDown");
  await change("Open", "Delete");
  expect(document.activeElement).toBe(screen.getByRole("menu"));
  await press("Enter");
  await press(" ");
  expect(chosen).toEqual([]);
  await press("ArrowDown");
  expect(focused()).toBe("Open");
});

test("an item that is pressed is the same element when others come before it", async () => {
  const { change, item } = menu("Open", "Rename", "Delete");
  const pressed = item("Rename");
  await change("Open", "Delete", "Rename");
  expect(item("Rename")).toBe(pressed);
});

test("a match that is pressed is the same element when another comes before it", async () => {
  const vessel = { id: "v", label: "Heart valve" };
  const { rerender } = render(GraphSearch, {
    nodes: [vessel],
    onchoose: () => undefined,
  });
  await fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "hear" },
  });
  const pressed = screen.getByRole("option");
  await rerender({ nodes: [{ id: "h", label: "Heart" }, { ...vessel }] });
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(screen.getAllByRole("option")[1]).toBe(pressed);
});

test("a link in the text is the same element when another comes before it, and twice the same node has two", async () => {
  const data = { nodes, edges: [{ source: "a", target: "c" }] };
  const { rerender } = render(GraphText, {
    ...{ data, words: DEFAULT_MESSAGES, edgeLabels: undefined, typed: false },
    ...{ selected: undefined, onclick: undefined, onmenu: undefined },
    ...{ asked: true, onask: () => undefined, alone: true },
  });
  const [link] = screen.getAllByRole("button", { name: "Chest" });
  await rerender({
    data: {
      nodes,
      edges: ["b", "c", "c"].map((target) => ({ source: "a", target })),
    },
  });
  const links = [...document.querySelectorAll(".skg-link")].slice(0, 3);
  expect(links.map(({ textContent }) => textContent.trim())).toEqual([
    "Organ",
    "Chest",
    "Chest",
  ]);
  expect(links[1]).toBe(link);
});

test("the button on the current node does not name one that is hidden, also where nothing is drawn after that", async () => {
  const { button, pass } = shown({ selected: ["b"] });
  button().focus();
  expect(button().getAttribute("aria-label")).toBe("b");
  await pass([
    { id: "a", label: "a" },
    { id: "c", label: "c" },
  ]);
  expect(button().getAttribute("aria-label")).toBe("Anatomy");
  await pass([{ id: "b", label: "Renamed" }]);
  expect(button().getAttribute("aria-label")).toBe("Renamed");
});

test("what is pressed is found again among other data: a node by its id, an edge by its ends, type and label", () => {
  const graph = (of: typeof edges, among = nodes) => {
    const data = { nodes: among, edges: of };
    const places = new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
    return toGraph(data, resolveStyles(data, {}), places, keys);
  };
  const keys = new Keys();
  const [first, second] = edges;
  let now = graph(edges);
  const pressed = edgeUnder(() => now, "1");
  const node = nodeUnder(() => now, keys.of("c"));
  expect([pressed.edge, node.node]).toEqual([second, nodes[2]]);
  const again = { ...second };
  now = graph([again, first]);
  expect(pressed.now!()!.edge).toBe(again);
  expect(node.now!()!.node).toBe(nodes[2]);
  now = graph([first], nodes.slice(0, 2));
  expect(pressed.now!()).toBeUndefined();
  expect(node.now!()).toBeUndefined();
});

test("where showNode fails later on the picture and the text go, and come back when it answers", async () => {
  const props = { nodes, edges, label: "Anatomy", ondataissue: () => {} };
  const { rerender, container } = render(GraphView, props);
  expect(screen.getByText(/3 nodes/)).toBeTruthy();
  const fails = (): boolean => {
    throw new Error("no rights yet");
  };
  await rerender({ ...props, showEdge: fails });
  expect(container.textContent.trim()).toBe("This graph cannot be shown.");
  await rerender({ ...props, showEdge: () => true });
  expect(screen.getByText(/3 nodes/)).toBeTruthy();
});

test("of two items with one label, of which one goes, the focus is on neither", async () => {
  const { chosen, change } = menu("Open", "Open", "Delete");
  await change("Open", "Delete");
  expect(document.activeElement).toBe(screen.getByRole("menu"));
  await press("Enter");
  expect(chosen).toEqual([]);
});

async function searching() {
  const onchoose = vi.fn<(node: { id: string }) => void>();
  const node = (label: string) => ({ id: label, label });
  const { rerender } = render(GraphSearch, {
    nodes: [node("Heart"), node("Heart valve")],
    onchoose,
  });
  const field = screen.getByRole("combobox");
  field.focus();
  await fireEvent.input(field, { target: { value: "hea" } });
  await press("ArrowDown");
  await press("ArrowDown");
  const active = () => document.querySelector("[aria-selected=true]");
  expect(active()?.textContent.trim()).toBe("Heart valve");
  return {
    chosen: () => onchoose.mock.calls.map(([{ id }]) => id),
    active: () => active()?.textContent.trim(),
    change: (...labels: string[]) => rerender({ nodes: labels.map(node) }),
  };
}

test("Enter does not choose the only match left where the one that was active has gone", async () => {
  const { change, chosen, active } = await searching();
  await change("Heart");
  expect(active()).toBeUndefined();
  await press("Enter");
  expect(chosen()).toEqual([]);
});

test("the active match stays that when the nodes come in new objects", async () => {
  const { change, chosen, active } = await searching();
  await change("Heart", "Hearing", "Heart valve");
  expect(active()).toBe("Heart valve");
  await press("Enter");
  expect(chosen()).toEqual(["Heart valve"]);
});

test("a link in the text that is moved keeps the focus", async () => {
  const data = (...targets: string[]) => ({
    nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id })),
    edges: targets.map((target) => ({ source: "a", target })),
  });
  const { rerender } = render(GraphText, {
    ...{ data: data("b", "c", "d"), words: DEFAULT_MESSAGES, typed: false },
    ...{ edgeLabels: undefined, selected: undefined, onmenu: undefined },
    onclick: () => undefined,
    ...{ asked: true, onask: () => undefined, alone: true },
  });
  const link = document.querySelectorAll<HTMLElement>(".skg-link")[2];
  expect(link.textContent.trim()).toBe("d");
  link.focus();
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  await rerender({ data: data("d", "b", "c") });
  await tick();
  // The page is not scrolled for it: the user may have scrolled elsewhere
  expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  focus.mockRestore();
  expect(document.activeElement).toBe(link);
  expect(link.isConnected).toBe(true);
});

test("the focus in the open text does not hold up other data of thousands of nodes", async () => {
  const time = async (isFocused: boolean) => {
    const { component, unmount } = render(StateTextHost, { count: 3_000 });
    if (isFocused) document.querySelector<HTMLElement>(".skg-name")!.focus();
    const from = performance.now();
    (component as unknown as { replace(): void }).replace();
    flushSync();
    await tick();
    const taken = performance.now() - from;
    if (isFocused) expect(document.activeElement?.className).toBe("skg-list");
    unmount();
    return taken;
  };
  await time(false);
  // By the square of their number it was more than two seconds longer
  expect(await time(true)).toBeLessThan(2 * (await time(false)) + 500);
}, 30_000);

test("a hidden node is not told as the current one where nothing is drawn after that", async () => {
  const { heard, button, pass } = shown({ selected: ["b"] });
  button().focus();
  expect(heard.splice(0)).toEqual(["current b"]);
  await pass([{ id: "a", label: "a" }]);
  button().blur();
  button().focus();
  expect(heard).not.toContain("current b");
});

// The page's active element is the host there
function shadow() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = host.attachShadow({ mode: "open" });
  return { root, target: root.appendChild(document.createElement("div")) };
}

test("in a shadow root an entry of the legend that is moved keeps the focus", async () => {
  const { root, target } = shadow();
  const props = { nodeTypes: ["a", "b", "c"], ontoggle: () => undefined };
  const { rerender } = render(GraphLegend, { target, props });
  const [first] = root.querySelectorAll("button");
  first.focus();
  await rerender({ nodeTypes: ["b", "c", "a"] });
  await tick();
  expect(root.activeElement).toBe(first);
});

test("in a shadow root the active match is scrolled into view", async () => {
  const { root, target } = shadow();
  const nodes = ["Heart", "Heart valve"].map((id) => ({ id, label: id }));
  render(GraphSearch, { target, props: { nodes, onchoose: () => undefined } });
  const field = root.querySelector("input")!;
  await fireEvent.input(field, { target: { value: "hea" } });
  const seen = vi.fn();
  for (const option of root.querySelectorAll("[role=option]"))
    option.scrollIntoView = seen;
  await fireEvent.keyDown(field, { key: "ArrowDown" });
  expect(seen).toHaveBeenCalledTimes(1);
});

test("a legend with thousands of hidden types does not look through all of them for each", () => {
  const types = Array.from({ length: 3_000 }, (_, i) => `type ${i}`);
  const hidden = [...types];
  const includes = vi.spyOn(hidden, "includes");
  render(GraphLegend, {
    ...{ nodeTypes: types, hidden: { node: hidden } },
    ontoggle: () => undefined,
  });
  expect(includes).not.toHaveBeenCalled();
  expect(document.querySelectorAll(".skg-off")).toHaveLength(3_000);
});

test("the keys act on the node as the application has it by now, also where nothing is drawn after that", async () => {
  const { heard, doubled, button, pass } = shown({ selected: ["b"] });
  button().focus();
  const renamed = { id: "b", label: "Renamed" };
  await pass([{ id: "a", label: "a" }, renamed]);
  await press("Enter");
  expect(doubled[0][0]).toBe(renamed);
  await press(" ");
  expect(heard.at(-1)).toBe("click b");
});

test("a key that was on its way when the node with the focus went is not for the one that has come to its place", async () => {
  const { heard, doubled, button, show } = shown({ selected: ["b"] });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  await show([
    { id: "a", label: "a" },
    { id: "c", label: "c" },
  ]);
  const [last] = heard.splice(0).slice(-1);
  expect(["current a", "current c"]).toContain(last);
  // The page may have been busy since: it is the press that counts
  now.mockReturnValue(10_700);
  await pressAt(" ", 10_100);
  await pressAt("Enter", 10_200);
  await pressAt("ContextMenu", 10_300);
  expect([heard, doubled]).toEqual([[], []]);
  now.mockReturnValue(10_000);
  await pictured();
  await pressAt(" ", 10_400);
  expect(heard).toEqual([]);
  await pressAt(" ", 10_600);
  expect(heard).toEqual([last.replace("current", "click")]);
  now.mockRestore();
});

test("where the node goes while the focus is in its menu, the first keys after that are not for its neighbour", async () => {
  const { heard, doubled, button, show } = shown({ selected: ["b"] });
  button().focus();
  const list = document.body.appendChild(document.createElement("div"));
  list.setAttribute("role", "menu");
  list.tabIndex = -1;
  list.focus();
  await show([
    { id: "a", label: "a" },
    { id: "c", label: "c" },
  ]);
  const now = vi.spyOn(performance, "now").mockReturnValue(20_000);
  button().focus();
  heard.splice(0);
  await pressAt(" ", 20_005);
  await pressAt("Enter", 20_010);
  expect([heard, doubled]).toEqual([[], []]);
  await pictured();
  await pressAt(" ", 20_600);
  expect(heard).toHaveLength(1);
  expect(heard[0]).toMatch(/^click [ac]$/);
  now.mockRestore();
  list.remove();
});

test("a key counts at once for the node that the user has gone to since", async () => {
  const { heard, button, show } = shown({ selected: ["a"] });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  await show([
    { id: "b", label: "b" },
    { id: "c", label: "c" },
  ]);
  await pictured();
  await pressAt("ArrowRight", 10_050);
  await pressAt(" ", 10_060);
  expect(heard.slice(-2)).toEqual(["current c", "click c"]);
  now.mockRestore();
});

test("keys that were pressed before anything was seen of the change act on no node, also after an arrow key", async () => {
  const { heard, doubled, button, show } = shown({ selected: ["a"] });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  await show([
    { id: "b", label: "b" },
    { id: "c", label: "c" },
  ]);
  // A picture may take a slow machine longer than half a second
  now.mockReturnValue(10_900);
  await pressAt("ArrowRight", 9_900);
  await pressAt("Enter", 9_950);
  await pressAt(" ", 10_800);
  expect(doubled).toEqual([]);
  expect(heard.filter((one) => one.startsWith("click"))).toEqual([]);
  await pictured();
  await pressAt("Enter", 11_300);
  expect(doubled).toEqual([]);
  await pressAt("Enter", 11_500);
  expect(doubled).toHaveLength(1);
  now.mockRestore();
});

test("where the node goes while the focus is in a dialog of the application's, the first keys after that are not for its neighbour", async () => {
  const { heard, doubled, button, show } = shown({ selected: ["b"] });
  const own = button();
  own.focus();
  const outside = document.body.appendChild(document.createElement("button"));
  outside.focus();
  await show([
    { id: "a", label: "a" },
    { id: "c", label: "c" },
  ]);
  const now = vi.spyOn(performance, "now").mockReturnValue(20_000);
  own.focus();
  await pressAt("Enter", 20_010);
  await pictured();
  await pressAt("Enter", 20_400);
  expect(doubled).toEqual([]);
  await pressAt("Enter", 20_600);
  expect(doubled).toHaveLength(1);
  // Nothing has gone since
  outside.focus();
  now.mockReturnValue(30_000);
  own.focus();
  await pressAt("Enter", 30_010);
  expect(doubled).toHaveLength(2);
  expect(heard.at(-1)).toMatch(/^double [ac]$/);
  now.mockRestore();
  outside.remove();
});

test("where the graph was out of sight when the node went, the half second begins when it is back", async () => {
  const { doubled, button, show, arrange, arranged } = shown({
    selected: ["b"],
  });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  await arrange();
  await show([
    { id: "a", label: "a" },
    { id: "c", label: "c" },
  ]);
  await pictured();
  now.mockReturnValue(12_000);
  await arranged({ a: { x: 0, y: 50 }, c: { x: 200, y: 50 } });
  await pressAt("Enter", 12_010);
  await pictured();
  await pressAt("Enter", 12_400);
  expect(doubled).toEqual([]);
  await pressAt("Enter", 12_600);
  expect(doubled).toHaveLength(1);
  now.mockRestore();
});

test("a click of assistive technology and the browser's own word for a menu count by their time as a key does", async () => {
  const { heard, button, show } = shown({ selected: ["b"] });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  await show([{ id: "a", label: "a" }]);
  await pictured();
  heard.splice(0);
  const sent = (type: string, when: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "timeStamp", { value: when });
    return fireEvent(button(), event);
  };
  await sent("click", 10_400);
  await sent("contextmenu", 10_400);
  expect(heard).toEqual([]);
  await sent("click", 10_600);
  expect(heard).toEqual(["click a"]);
  await pressAt("a", 10_100);
  await sent("contextmenu", 10_700);
  expect(heard.at(-1)).toMatch(/^menu a /);
  now.mockRestore();
});

test("where nodes have gone before the focus was ever there, the first key counts at once", async () => {
  const { doubled, button, show } = shown({ selected: ["b"] });
  await show([{ id: "a", label: "a" }]);
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  button().focus();
  await pressAt("Enter", 10_010);
  expect(doubled).toHaveLength(1);
  now.mockRestore();
});

test("a press on a node frees the keys for it at once", async () => {
  const { doubled, button, show, press } = shown({ selected: ["b"] });
  button().focus();
  const now = vi.spyOn(performance, "now").mockReturnValue(10_000);
  const [a, c] = ["a", "c"].map((id) => ({ id, label: id }));
  await show([a, c]);
  await pictured();
  press(a);
  await pressAt("Enter", 10_100);
  expect(doubled).toHaveLength(1);
  now.mockRestore();
});

test("where the entry of the legend that has the focus goes, the legend has it", async () => {
  const props = { nodeTypes: ["a", "b"], ontoggle: () => undefined };
  const { rerender } = render(GraphLegend, props);
  screen.getByRole("button", { name: "a" }).focus();
  await rerender({ nodeTypes: ["b"] });
  await tick();
  expect(document.activeElement).toBe(screen.getByRole("group"));
});
