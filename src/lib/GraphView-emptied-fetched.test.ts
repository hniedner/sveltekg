// A layout that is not there when the drawing begins: after data that were gone for a moment, or as a page's first one.
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  chain,
  circle,
  cold,
  leaveAll,
  leaving,
  lung,
  moves,
  names,
  star,
} from "../../test/cold-graph.ts";
import { coldPage, ticks } from "../../test/held-layouts.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(leaveAll);

const refusal = () => screen.queryByText("The graph could not be drawn.");
const nothing = { nodes: [], edges: [] };

test("under auto, a graph that follows emptied data and whose layout cannot be loaded is drawn by the layout there was", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { page, graph, change } = await cold({ layout: "auto", ...star });
  page.fail("hierarchy");
  await change(nothing);
  await change(chain);
  await ticks();
  page.flushSync();
  expect(refusal()).toBeNull();
  expect(graph.made()).toBe(2);
  expect(graph.shown()).toEqual(["a", "b", "c", "d"]);
});

test("under auto, that one layout could not be loaded keeps no other one from being loaded, and is not tried again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { page, told, change } = await cold({ layout: "auto", ...star });
  page.fail("hierarchy");
  for (const data of [nothing, chain, nothing, circle, nothing, chain]) {
    await change(data);
    await ticks();
    page.flushSync();
  }
  expect(refusal()).toBeNull();
  expect(told).toContain("force");
  expect({
    force: page.requests("force"),
    hierarchy: page.requests("hierarchy"),
  }).toEqual({ force: 1, hierarchy: 1 });
});

test("a drawing that is there before the first layout is marked once it shows the graph, not before", async () => {
  const page = await coldPage();
  page.hold("radial");
  const graph = await page.loadingGraph({
    layout: "radial",
    selected: ["a"],
    spotlight: "b",
  });
  leaving.push(() => void graph.leave());
  await graph.loaded();
  const drawing = graph.create.mock.results[0].value as { mark: () => void };
  const mark = vi.spyOn(drawing, "mark");
  await ticks();
  page.flushSync();
  expect(mark).not.toHaveBeenCalled();
  expect(() => graph.marked()).toThrow();
  await page.arrive("radial");
  expect(graph.marked()).toEqual({
    selected: ["a"],
    muted: ["c"],
    mutedEdges: [1],
  });
});

test("the picture that comes back where neither an own layout nor force is to be had is shown whole", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { page, graph, change } = await cold({
    layout: "radial",
    nodes: [...names("a b c"), lung],
  });
  page.fail("force");
  let refuse: (error: Error) => void = () => undefined;
  const layout: LayoutFunction = () =>
    new Promise((_, reject) => (refuse = reject));
  await change({ layout });
  graph.graph.fit();
  page.flushSync();
  graph.since();
  refuse(new Error("none"));
  await ticks();
  page.flushSync();
  expect(moves(graph)).toContain("fit");
});

test("what lies over the drawing is in its place, and the gestures are set, before the first picture", async () => {
  const page = await coldPage();
  page.hold("radial");
  const graph = await page.loadingGraph({
    layout: "radial",
    gestures: "shared",
  });
  leaving.push(() => void graph.leave());
  await graph.loaded();
  await ticks();
  page.flushSync();
  expect(graph.shown()).toEqual([]);
  expect(document.querySelector(".skg-minimap")).not.toBeNull();
  expect(graph.gestures()?.[0]).toBe("shared");
});
