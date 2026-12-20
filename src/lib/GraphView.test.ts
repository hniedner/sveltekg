import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { GraphView } from "./index.ts";

const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
];
const edges = [{ source: "a", target: "b", type: "is_a" }];

test("the graph is a group with the name the application gives it", () => {
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByRole("group", { name: "Anatomy" })).toBeTruthy();
});

test("a graph with nodes states how many nodes and edges it holds", () => {
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByRole("group").textContent).toContain("2 nodes, 1 edges");
});

test("a graph without nodes shows the empty message, the application's when given", () => {
  const { unmount } = render(GraphView, { nodes: [], edges: [], label: "A" });
  expect(screen.getByRole("group").textContent).toContain("No graph to show");
  unmount();
  render(GraphView, {
    nodes: [],
    edges: [],
    label: "A",
    emptyMessage: "Nothing found",
  });
  expect(screen.getByRole("group").textContent).toContain("Nothing found");
});
