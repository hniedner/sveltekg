// The button of an edge in the graph as text is that edge's alone: once the edge is hidden its button goes, and the key or
// the click that follows never acts on another edge. That with an id for each edge: edge-text.test.ts
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { expect, test, vi } from "vitest";
import { GraphView, type GraphEdge } from "./index.ts";

type Edge = GraphEdge & { readonly note: string };

const nodes = ["A", "B", "C"].map((id) => ({ id, label: id }));
const edge = (note: string, more: Partial<GraphEdge> = {}): Edge => ({
  ...{ source: "A", target: "B", label: "r", note },
  ...more,
});

async function open(edges: readonly Edge[]) {
  const onedgeclick = vi.fn<(edge: Edge) => void>();
  const view = render(GraphView<(typeof nodes)[number], Edge>, {
    ...{ nodes, edges, label: "x", onedgeclick },
  });
  const buttons = () => [...document.querySelectorAll(".skg-edge")];
  await waitFor(() => expect(buttons()).toHaveLength(edges.length));
  const clicked = () => onedgeclick.mock.calls.map(([{ note }]) => note);
  return { ...view, buttons, clicked };
}

const ALIKE: [string, readonly [Edge, Edge]][] = [
  ["of another type", [edge("1", { type: "x" }), edge("2", { type: "y" })]],
  ["alike but for their data", [edge("1"), edge("2")]],
  [
    "one with the id that the other's target has",
    [edge("1", { id: "B", target: "C" }), edge("2")],
  ],
];

test.each(ALIKE)(
  "of two edges, %s, the button of the one that is hidden goes",
  async (_, edges) => {
    const { buttons, clicked, rerender } = await open(edges);
    const [first, second] = buttons() as HTMLElement[];
    first.focus();
    await rerender({ showEdge: ({ note }: Edge) => note !== "1" });
    await tick();
    expect(first.isConnected).toBe(false);
    // What a key does next is not done to the other edge
    const { activeElement } = document;
    expect(activeElement?.matches(".skg-edge")).toBe(false);
    await fireEvent.click(first);
    expect(clicked()).toEqual([]);
    await fireEvent.click(buttons()[0]);
    expect(clicked()).toEqual(["2"]);
    expect(second).toBeDefined();
  },
);

test("the button of an edge keeps the focus where the data come anew, with other objects for the same edges", async () => {
  const given = () => [edge("1", { type: "x" }), edge("2", { type: "y" })];
  const { buttons, rerender } = await open(given());
  const [, second] = buttons() as HTMLElement[];
  second.focus();
  await rerender({ edges: given() });
  await tick();
  expect(document.activeElement).toBe(second);
});

test("one object that is given twice has its buttons, and no error", async () => {
  const one = edge("1");
  const { clicked } = await open([one, one]);
  for (const button of screen.getAllByRole("button", { name: "A, r, B" }))
    await fireEvent.click(button);
  expect(clicked()).toEqual(["1", "1"]);
});
