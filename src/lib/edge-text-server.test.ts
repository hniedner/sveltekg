// @vitest-environment node
// The server's page carries the graph as text in words alone: a button there would do nothing.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { GraphView } from "./index.ts";

// A guard: it holds before there are buttons for edges at all
test("a server render has no button for an edge, though the application listens to clicks on edges", () => {
  const props = {
    nodes: [
      { id: "a", label: "Heart" },
      { id: "c", label: "Chest" },
    ],
    edges: [{ id: "e", source: "a", target: "c", label: "part of" }],
    label: "Anatomy",
    onedgeclick: () => undefined,
    selectedEdges: ["e"],
  };
  const { body } = render(GraphView, { props });
  expect(body).toContain("part of");
  expect(body).not.toContain("<button");
  expect(body).not.toContain("Heart, part of, Chest");
});
