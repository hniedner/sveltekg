// The `labels` property of GraphView, over a drawing that only notes what it is asked for (test/drawn-graph.ts). What
// a drawing then shows is for labels-ways.test.ts and site/browser/label-ways.spec.ts.
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { drawnGraph, loadingGraph } from "../../test/drawn-graph.ts";

const asText = () => document.querySelector("details")!.textContent;
const named = () =>
  screen.getByRole("img", { name: /^Anatomy/ }).getAttribute("aria-label");

test("a way of labels that is given from the start reaches the drawing once it is loaded", async () => {
  const graph = await loadingGraph({ labels: "pills" });
  await graph.loaded();
  expect(graph.way()).toBe("pills");
});

test("another way of labels reaches the drawing and changes nothing else: not the places, the view, the text or the names", async () => {
  const graph = await drawnGraph();
  await fireEvent.click(screen.getByText(/^Graph as text/));
  await waitFor(() => expect(asText()).toContain("Heart"));
  const before = [asText(), named()];
  for (const way of ["pills", "off", "plain"] as const) {
    const asked = graph.after(() => void graph.change({ labels: way }));
    expect(graph.way()).toBe(way);
    expect(asked).toEqual([]);
    expect([asText(), named()]).toEqual(before);
  }
});

test.each([undefined, null, "bold", "toString", 3])(
  "a way of labels of %s is taken for plain",
  async (unknown) => {
    const graph = await drawnGraph({ labels: "pills" });
    expect(graph.way()).toBe("pills");
    await graph.change({ labels: unknown as "plain" });
    await waitFor(() => expect(graph.way()).toBe("plain"));
  },
);
