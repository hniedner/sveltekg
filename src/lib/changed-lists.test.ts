// What the user has under the pointer or the focus stays that when the data or the items change: nothing else is chosen.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import BoundaryHost from "../../test/BoundaryHost.svelte";
import { shown } from "../../test/graph-keys.ts";
import { edges, nodes } from "../../test/drawn-graph.ts";
import { Keys, toGraph } from "./graph.ts";
import { edgeUnder, nodeUnder } from "./pressed.ts";
import GraphText from "./GraphText.svelte";
import { GraphMenu, GraphSearch } from "./index.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import { resolveStyles } from "./style.ts";

const focused = () => document.activeElement?.textContent.trim();
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement!, { key });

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

test("where showNode fails later on, a boundary around the graph takes the picture away", async () => {
  const failure = vi.spyOn(console, "error").mockReturnValue();
  const { rerender } = render(BoundaryHost, { hides: false });
  expect(screen.getByText(/2 nodes/)).toBeTruthy();
  await rerender({ hides: true });
  expect(screen.getByText("No graph")).toBeTruthy();
  expect(screen.queryByText(/2 nodes/)).toBeNull();
  failure.mockRestore();
});
