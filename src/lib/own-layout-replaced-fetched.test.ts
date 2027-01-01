// A layout of the application's own that another one takes the place of, while that is yet to be loaded: the function is
// asked no more, and its failure is not the next layout's.
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  cold,
  failingLayouts,
  leaveAll,
  leaving,
  moves,
  names,
} from "../../test/cold-graph.ts";
import { coldPage, ticks, type Fetched } from "../../test/held-layouts.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(leaveAll);

const inARow = ({ nodes }: Pick<Parameters<LayoutFunction>[0], "nodes">) =>
  new Map(nodes.map(({ id }, x) => [id, { x, y: 0 }]));

const FAILED = "The graph could not be drawn.";

const ORDERS: [string, readonly Fetched[]][] = [
  ["the next layout comes first", ["radial", "force"]],
  ["`force` comes first", ["force", "radial"]],
];

test.each(
  failingLayouts.flatMap(([name, layout]) =>
    ORDERS.map(([when, order]) => [name, when, layout, order] as const),
  ),
)(
  "where a first layout of the application's own %s, the one that it gives next is drawn, if %s",
  async (_, _when, layout, order) => {
    const page = await coldPage();
    for (const part of order) page.hold(part);
    const graph = await page.drawnGraph({ layout });
    leaving.push(() => void graph.leave());
    await ticks();
    await graph.change({ layout: "radial" });
    page.flushSync();
    graph.since();
    for (const part of order) await page.arrive(part);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(moves(graph).slice(0, 2)).toEqual(["show a b c", "fit"]);
    await expect(graph.graph.toPng()).resolves.toBeInstanceOf(Blob);
  },
);

test("a layout of the application's own hears nothing of the next graph, which comes with another layout", async () => {
  const layout = vi.fn(inARow);
  const { page, graph, change, arrive } = await cold({ layout });
  await change({ nodes: [], edges: [] });
  page.hold("hierarchy");
  layout.mockClear();
  await change({ nodes: names("p q"), layout: "hierarchy" });
  await arrive("hierarchy");
  expect(layout).not.toHaveBeenCalled();
  expect(moves(graph)).toContain("show p q");
});

test("where the layout that it gives next cannot be loaded, one of the application's own that has drawn the graph stands in, also while it was asked again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let answer = (): void => undefined;
  const layout = vi.fn<LayoutFunction>(inARow);
  const { page, graph, change } = await cold({ layout });
  layout.mockImplementation(
    (asked) =>
      new Promise((done) => {
        answer = () => done(inARow(asked));
      }),
  );
  graph.graph.relayout();
  page.flushSync();
  page.fail("radial");
  await change({ layout: "radial" });
  await ticks();
  page.flushSync();
  answer();
  await ticks();
  page.flushSync();
  expect(screen.queryByText(FAILED)).toBeNull();
  await expect(graph.graph.toPng()).resolves.toBeInstanceOf(Blob);
});
