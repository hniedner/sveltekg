// The entries of the graph as text and how it opens by itself. What the text says: GraphView.test.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test, vi } from "vitest";
import { edges, nodes } from "../../test/drawn-graph.ts";
import type { GraphData } from "./data.ts";
import GraphText from "./GraphText.svelte";
import { DEFAULT_MESSAGES } from "./messages.ts";

// Without a drawing beside it, and with a view that keeps whether it is to be open
function alone(data: GraphData = { nodes, edges }) {
  const onask = vi.fn((asked: boolean) => void view.rerender({ asked }));
  const view = render(GraphText, {
    data,
    words: DEFAULT_MESSAGES,
    selected: undefined,
    onclick: undefined,
    onmenu: undefined,
    asked: undefined,
    onask,
    alone: true,
  });
  const text = document.querySelector("details")!;
  return { onask, text, ...view };
}
const entries = () => [...document.querySelectorAll(".skg-item")];

test("a node named in another's entry moves the focus to its own entry", async () => {
  alone();
  await fireEvent.click(screen.getByRole("button", { name: "part_of: Chest" }));
  await vi.waitFor(() => expect(document.activeElement).toBe(entries()[2]));
});

test("the entry of a node without edges has no list, which would be read as an empty one", () => {
  alone({ nodes, edges: edges.slice(0, 1) });
  expect(entries().map((entry) => entry.querySelector("ul") !== null)).toEqual([
    true,
    true,
    false,
  ]);
});

test("a graph opens by itself up to 10,000 nodes and edges together", () => {
  const many = Array.from({ length: 9_999 }, (_, i) => ({
    id: `n${i}`,
    label: "",
  }));
  const loop = { source: "n0", target: "n0" };
  const last = alone({ nodes: many, edges: [loop] });
  expect(last.text.open).toBe(true);
  last.unmount();
  expect(alone({ nodes: many, edges: [loop, loop] }).text.open).toBe(false);
  // So many entries take a second
}, 30_000);

test("many edges are enough for a graph not to open by itself", () => {
  const many = Array.from({ length: 10_000 }, () => edges[0]);
  expect(alone({ nodes, edges: many }).text.open).toBe(false);
});

test("a very long name is written out in its own entry, and not once more for every edge", () => {
  const long = "Lymph node ".repeat(2_000).trim();
  const rest = Array.from({ length: 300 }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
  }));
  const { text } = alone({
    nodes: [{ id: "long", label: long }, ...rest],
    edges: rest.map(({ id }) => ({ source: "long", target: id })),
  });
  expect(entries()[0].textContent).toContain(long);
  // Of each of the others that lead to it, its beginning
  expect(entries()[1].textContent).toContain("Lymph node Lymph node");
  expect(text.outerHTML.length).toBeLessThan(20 * long.length);
});

test("a text that has opened by itself is not taken for one that the user has opened", async () => {
  const { onask, text } = alone();
  expect(text.open).toBe(true);
  // As the browser tells of it
  await fireEvent(text, new Event("toggle"));
  expect(onask).not.toHaveBeenCalled();
  text.open = false;
  await fireEvent(text, new Event("toggle"));
  expect(onask.mock.calls).toEqual([[false]]);
});

// An application that empties its graph and takes the view away in one go
test("a text that is emptied under the focus and taken away at once gives the focus to nothing, without an error", async () => {
  const unhandled: unknown[] = [];
  const hear = (reason: unknown) => void unhandled.push(reason);
  process.on("unhandledRejection", hear);
  const { rerender, unmount } = render(GraphText, {
    data: { nodes, edges },
    words: DEFAULT_MESSAGES,
    selected: undefined,
    onclick: () => {},
    onmenu: undefined,
    asked: true,
    onask: () => {},
    alone: true,
  });
  document.querySelector<HTMLElement>(".skg-name")!.focus();
  try {
    const gone = rerender({ data: { nodes: [], edges: [] } });
    flushSync();
    unmount();
    await gone;
    // What was handed on runs after the update, and a rejection is told of in a later task
    await new Promise((done) => setTimeout(done));
  } finally {
    process.off("unhandledRejection", hear);
  }
  expect(unhandled).toEqual([]);
  expect(document.activeElement).toBe(document.body);
});
