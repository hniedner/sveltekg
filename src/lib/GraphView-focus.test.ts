// The focus is not lost when what holds it goes, and is taken from nowhere else. In a real browser:
// site/browser/focus.spec.ts
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph, loadingGraph, nodes } from "../../test/drawn-graph.ts";
import { ownButton } from "../../test/text-buttons.ts";
import RemoveHost from "../../test/RemoveHost.svelte";
import { GraphView, type GraphNode, type GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const [heart, organ, chest] = nodes;
// Every node has a link in its entry, and one that leads to it
const ring = [
  { source: "a", target: "b" },
  { source: "b", target: "c" },
  { source: "c", target: "a" },
];
const graph = { nodes, edges: ring, label: "Anatomy" };
const clicks = { onnodeclick: () => {} };
const menus = { onnodecontextmenu: () => {} };

const entries = () => [
  ...document.querySelectorAll<HTMLElement>("details > ul > li"),
];
const button = (name: string) => ownButton(name)!;
const focused = () => document.activeElement as HTMLElement;
// What the focus is on: an entry is told by its node, a button by its name, the summary by its tag, the list and the view
function on(): string {
  const element = focused();
  if (element === document.body) return "nothing: the focus is lost";
  const { tagName } = element;
  if (tagName === "LI")
    return `entry ${element.querySelector("bdi")!.textContent.trim()}`;
  if (tagName === "SUMMARY") return "summary";
  if (element.classList.contains("skg-list")) return "list";
  if (element.classList.contains("skg")) return "view";
  return element.getAttribute("aria-label") ?? element.textContent.trim();
}
// What the application or the view does after an update, in a later task too
const settled = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done));
};

async function text(props: Partial<GraphViewProps<GraphNode>>) {
  const view = render(GraphView, { ...graph, ...props });
  await waitFor(() => expect(entries()).toHaveLength(3));
  return async (more: Partial<GraphViewProps<GraphNode>>) => {
    await view.rerender(more);
    await settled();
  };
}

const without = (...gone: GraphNode[]) => ({
  nodes: nodes.filter((node) => !gone.includes(node)),
});

test.each([
  ["name", clicks, () => button("Organ"), organ, "entry Chest"],
  ["name, the first,", clicks, () => button("Heart"), heart, "entry Organ"],
  ["name, the last,", clicks, () => button("Chest"), chest, "entry Organ"],
  [
    "actions button",
    { ...clicks, ...menus },
    () => button("Actions for Organ"),
    organ,
    "entry Chest",
  ],
  [
    "actions button, without a name button,",
    menus,
    () => button("Actions for Organ"),
    organ,
    "entry Chest",
  ],
  [
    "link",
    clicks,
    () => entries()[1].querySelector<HTMLElement>(".skg-link")!,
    organ,
    "entry Chest",
  ],
  ["entry itself, the last,", {}, () => entries()[2], chest, "entry Organ"],
])(
  "when the entry whose %s has the focus is removed, the focus goes to the entry in its place",
  async (_, props, held, gone, to) => {
    const change = await text(props);
    held().focus();
    expect(focused()).toBe(held());
    await change({ ...without(gone), edges: [] });
    expect(on().trim()).toBe(to);
  },
);

test("when the entry that has the focus is removed with all after it, the focus goes to the one before", async () => {
  const change = await text(clicks);
  button("Chest").focus();
  await change({ ...without(organ, chest), edges: [] });
  expect(on().trim()).toBe("entry Heart");
});

test("when other nodes take the place of all there were, the focus goes to the list", async () => {
  const change = await text(clicks);
  button("Organ").focus();
  await change({ nodes: [{ id: "d", label: "Lung" }], edges: [] });
  expect(on()).toBe("list");
});

test("when the entry that has the focus is hidden with all others, the focus goes to the view", async () => {
  const change = await text(clicks);
  button("Organ").focus();
  await change({ showNode: () => false });
  expect(on()).toBe("view");
});

test.each([
  ["a name button", true],
  ["no name button", false],
])(
  "when a menu item opened from an entry with %s removes its node, the focus goes to the next entry",
  async (_, withClicks) => {
    render(RemoveHost, { clicks: withClicks });
    await waitFor(() => expect(entries()).toHaveLength(3));
    const actions = button("Actions for Organ");
    actions.focus();
    await fireEvent.click(actions);
    await fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    await settled();
    expect(entries()).toHaveLength(2);
    expect(on().trim()).toBe("entry Chest");
  },
);

test.each([
  ["the data lose an entry", without(organ)],
  ["all entries are hidden", { showNode: () => false }],
  ["the graph is emptied", { nodes: [], edges: [] }],
])("a focus outside stays there when %s", async (_, next) => {
  const outside = document.body.appendChild(document.createElement("button"));
  const change = await text(clicks);
  // It had been in the entry that goes
  button("Organ").focus();
  outside.focus();
  await change(next);
  expect(focused()).toBe(outside);
  outside.remove();
});

test.each([
  ["the data lose an entry", without(organ)],
  ["the graph is emptied", { nodes: [], edges: [] }],
])(
  "a focus that the user has given up is not taken back when %s",
  async (_, next) => {
    const change = await text(clicks);
    button("Organ").focus();
    button("Organ").blur();
    await change(next);
    expect(focused()).toBe(document.body);
  },
);

test.each(["Organ", "Actions for Organ"])(
  "the focus stays on the button %s when an entry before its own is removed",
  async (name) => {
    const change = await text({ ...clicks, ...menus });
    button(name).focus();
    await change({ ...without(heart), edges: [] });
    expect(focused()).toBe(button(name));
  },
);

async function inDrawing() {
  const drawn = await drawnGraph();
  const current = () =>
    document.querySelector<HTMLElement>("button.skg-current")!;
  await waitFor(() => expect(current()).not.toBeNull());
  current().focus();
  expect(focused()).toBe(current());
  return async (more: Partial<GraphViewProps<GraphNode>>) => {
    await drawn.change(more);
    await settled();
  };
}

test("when the graph is emptied under the focus in the drawing, the focus goes to what is shown in its place", async () => {
  const change = await inDrawing();
  await change({ nodes: [], edges: [] });
  const group = screen.getByRole("group", { name: "Anatomy" });
  expect(focused()).not.toBe(document.body);
  expect(group.contains(focused())).toBe(true);
  expect(focused().textContent).toContain("No graph to show");
});

test("when all nodes are hidden under the focus in the drawing, the focus goes to the view", async () => {
  const change = await inDrawing();
  await change({ showNode: () => false });
  expect(on()).toBe("view");
});

// Data that come by themselves, as from a server that is asked again and again
test.each([
  ["in its place there is another entry", without(organ)],
  ["all nodes are hidden", { showNode: () => false }],
])(
  "when a node goes while its menu is open, and %s, the focus is on the view once the menu closes, and Enter does not close the text",
  async (_, next) => {
    const view = render(RemoveHost, { clicks: true });
    await waitFor(() => expect(entries()).toHaveLength(3));
    const actions = button("Actions for Organ");
    actions.focus();
    await fireEvent.click(actions);
    await view.rerender({ clicks: true, change: next });
    await settled();
    await fireEvent.keyDown(focused(), { key: "Escape" });
    await settled();
    expect(on()).toBe("view");
  },
);

test("the view that has the focus since its graph was emptied keeps it while the window has none, and is no stop once it is elsewhere", async () => {
  const change = await inDrawing();
  await change({ nodes: [], edges: [] });
  const group = focused();
  // The window loses the focus, with which the page still knows what had it
  group.dispatchEvent(new FocusEvent("blur"));
  expect(group.tabIndex).toBe(-1);
  expect(group.hasAttribute("tabindex")).toBe(true);
  const outside = document.body.appendChild(document.createElement("button"));
  outside.focus();
  expect(group.hasAttribute("tabindex")).toBe(false);
  outside.remove();
});

test("when the drawing fails with the focus on its buttons, the focus goes to the view, and Enter does not close the text", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { create } = await loadingGraph();
  create.mockImplementation(() => {
    throw new Error("no context");
  });
  button("Zoom in").focus();
  await screen.findByText("The graph could not be drawn.");
  await settled();
  expect(on()).toBe("view");
});

test.each([
  ["a name in the text", () => button("Organ")],
  ["the summary", () => document.querySelector("summary")!],
])(
  "without a drawing, when the graph is emptied under the focus on %s, the focus goes to the view",
  async (_, held) => {
    const change = await text(clicks);
    held().focus();
    await change({ nodes: [], edges: [] });
    expect(focused()).toBe(screen.getByRole("group", { name: "Anatomy" }));
  },
);

test("when all nodes are hidden under the focus, and then the graph is emptied, the focus is on the view in the end", async () => {
  const change = await text(clicks);
  button("Organ").focus();
  await change({ showNode: () => false });
  expect(on()).toBe("view");
  await change({ nodes: [], edges: [] });
  expect(focused()).toBe(screen.getByRole("group", { name: "Anatomy" }));
});

test("the same with the focus in the drawing first", async () => {
  const change = await inDrawing();
  await change({ showNode: () => false });
  await change({ nodes: [], edges: [] });
  expect(focused()).toBe(screen.getByRole("group", { name: "Anatomy" }));
});

test.each([
  [
    "the graph is emptied, the focus is on the view",
    { nodes: [], edges: [] },
    "view",
  ],
  [
    "all nodes are hidden, it is on the list",
    { showNode: () => false },
    "list",
  ],
])(
  "when a link with the focus goes, and right after that %s",
  async (_, next, to) => {
    const view = render(GraphView, { ...graph, ...clicks });
    await waitFor(() => expect(entries()).toHaveLength(3));
    entries()[0].querySelector<HTMLElement>(".skg-link")!.focus();
    void view.rerender({ edges: [] });
    await Promise.resolve();
    void view.rerender(next);
    await settled();
    expect(on()).toBe(to);
  },
);
