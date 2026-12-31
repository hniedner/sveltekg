// A layout is loaded when it is first needed: what the graph does until it is there. Every test begins on a page that
// has loaded none (test/held-layouts.ts). Which files a browser fetches: site/browser/layouts-fetched.spec.ts
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  busy,
  chain,
  circle,
  cold,
  failingLayouts as failing,
  kindsOf,
  leaveAll,
  leaving,
  lung,
  moves,
  star,
  type Graph,
  type Props,
} from "../../test/cold-graph.ts";
import { coldPage, ticks, type Fetched } from "../../test/held-layouts.ts";
import type { GraphLayout, ResolvedLayout } from "./index.ts";

afterEach(leaveAll);

test.each<[string, GraphLayout, Props, Fetched[]]>([
  ["grid", "grid", {}, []],
  ["concentric", "concentric", {}, []],
  ["radial", "radial", {}, ["radial"]],
  ["hierarchy", "hierarchy", {}, ["hierarchy"]],
  ["force", "force", {}, ["force"]],
  ["auto for a star", "auto", star, ["radial"]],
  ["auto for a chain", "auto", chain, ["hierarchy"]],
  ["auto for a circle", "auto", circle, ["force"]],
])(
  "%s loads what it needs and no other layout",
  async (_, layout, data, of) => {
    const { page } = await cold({ ...data, layout });
    expect(page.asked()).toEqual(of);
  },
);

test.each<[GraphLayout, ResolvedLayout & Fetched]>([
  ["radial", "force"],
  ["radial", "hierarchy"],
  ["grid", "radial"],
])(
  "from %s to %s the arrangement stays, busy and untold, until the layout is there",
  async (from, to) => {
    const { page, graph, told, change, arrive } = await cold({ layout: from });
    page.hold(to);
    await change({ layout: to });
    expect({ moves: moves(graph), busy: busy(), told }).toEqual({
      moves: [],
      busy: "true",
      told: [from],
    });
    await arrive(to);
    expect({ moves: moves(graph).slice(0, 2), busy: busy(), told }).toEqual({
      moves: ["show a b c", "fit"],
      busy: "false",
      told: [from, to],
    });
  },
);

test.each<[string, "force" | "hierarchy", "force" | "hierarchy"]>([
  ["first", "hierarchy", "force"],
  ["last", "force", "hierarchy"],
])(
  "of two changes while layouts load the latest is drawn alone, when the one that is no longer wanted arrives %s",
  async (_, sooner, later) => {
    const { page, graph, told, change, arrive } = await cold();
    page.hold("hierarchy");
    page.hold("force");
    await change({ layout: "hierarchy" });
    await change({ layout: "force" });
    await arrive(sooner);
    const between = { shows: moves(graph).length > 0, told: [...told] };
    await arrive(later);
    const after = { shows: moves(graph).length > 0, told };
    expect([between, after]).toEqual(
      sooner === "force"
        ? [
            { shows: true, told: ["radial", "force"] },
            { shows: false, told: ["radial", "force"] },
          ]
        : [
            { shows: false, told: ["radial"] },
            { shows: true, told: ["radial", "force"] },
          ],
    );
  },
);

test.each<[string, GraphLayout, ResolvedLayout[]]>([
  ["one that is there already", "grid", ["radial", "grid"]],
  ["the one that is drawn", "radial", ["radial"]],
])(
  "a change back from a layout that is loading to %s holds, and what arrives draws nothing",
  async (_, layout, reported) => {
    const { page, graph, told, change, arrive } = await cold();
    page.hold("hierarchy");
    await change({ layout: "hierarchy" });
    await change({ layout });
    const atOnce = { busy: busy(), told: [...told] };
    moves(graph);
    await arrive("hierarchy");
    expect({ atOnce, moves: moves(graph), told }).toEqual({
      atOnce: { busy: "false", told: reported },
      moves: [],
      told: reported,
    });
  },
);

test("data that change while the layout loads are drawn at once, and in that layout once it is there", async () => {
  const { page, graph, told, change, arrive } = await cold();
  page.hold("hierarchy");
  await change({ layout: "hierarchy" });
  await change({ nodes: [...page.nodes, lung] });
  const meanwhile = { shown: graph.shown(), busy: busy(), told: [...told] };
  await arrive("hierarchy");
  expect({ meanwhile, shown: graph.shown(), told }).toEqual({
    meanwhile: { shown: ["a", "b", "c", "d"], busy: "true", told: ["radial"] },
    shown: ["a", "b", "c", "d"],
    told: ["radial", "hierarchy"],
  });
});

type Methods = Graph["graph"];

test.each<[string, string, (graph: Methods) => void]>([
  ["fit()", "fit", (graph) => graph.fit()],
  ["relayout()", "fit", (graph) => graph.relayout()],
  ["zoomIn()", "zoom 1", (graph) => graph.zoomIn()],
  ["zoomOut()", "zoom -1", (graph) => graph.zoomOut()],
  ["flyTo()", "glide to b", (graph) => graph.flyTo("b")],
  ["fitNodes()", "fit a b", (graph) => graph.fitNodes(["a", "b"])],
])(
  "%s asked for while a layout loads is done when it is there",
  async (_, done, ask) => {
    const { page, graph, change, arrive } = await cold();
    page.hold("hierarchy");
    await change({ layout: "hierarchy" });
    ask(graph.graph);
    page.flushSync();
    expect(moves(graph)).toEqual([]);
    await arrive("hierarchy");
    const after = moves(graph);
    expect(after[0]).toBe("show a b c");
    expect(after).toContain(done);
  },
);

test("a picture asked for while a layout loads comes when it is there", async () => {
  const { page, graph, change, arrive } = await cold();
  page.hold("hierarchy");
  await change({ layout: "hierarchy" });
  let came = false;
  const picture = graph.graph.toPng().then(() => (came = true));
  page.flushSync();
  await ticks();
  expect(came).toBe(false);
  await arrive("hierarchy");
  await expect(picture).resolves.toBe(true);
});

test("a graph that is gone before its layout arrives does nothing more", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { page, graph, told, change, arrive } = await cold();
  page.hold("hierarchy");
  await change({ layout: "hierarchy" });
  leaving.splice(0);
  graph.leave();
  await arrive("hierarchy");
  expect({ moves: moves(graph), told, logged: logged.mock.calls }).toEqual({
    moves: [],
    told: ["radial"],
    logged: [],
  });
});

test("under auto, relayout() that takes another layout waits for it with the arrangement there is", async () => {
  const { page, graph, told, change, arrive } = await cold({
    ...star,
    layout: "auto",
  });
  page.hold("hierarchy");
  // The layout in force stays with the new edges, until the graph is laid out anew
  await change({ edges: chain.edges });
  graph.since();
  graph.graph.relayout();
  page.flushSync();
  expect({ moves: moves(graph), busy: busy(), told }).toEqual({
    moves: [],
    busy: "true",
    told: ["radial"],
  });
  await arrive("hierarchy");
  expect(told).toEqual(["radial", "hierarchy"]);
});

test.each(failing)(
  "an own layout that %s before force is loaded has force drawn when that is there, and is told of",
  async (_, layout) => {
    const ondataissue = vi.fn();
    const { page, told, change, arrive } = await cold({ ondataissue });
    page.hold("force");
    await change({ layout });
    await ticks();
    page.flushSync();
    expect({ busy: busy(), told }).toEqual({ busy: "true", told: ["radial"] });
    await arrive("force");
    expect({ busy: busy(), told, issues: kindsOf(ondataissue) }).toEqual({
      busy: "false",
      told: ["radial", "force"],
      issues: ["failed-layout"],
    });
  },
);

test("an own layout that fails on a page's first picture, before force is loaded, has force drawn when that is there", async () => {
  const page = await coldPage();
  // The drawing and what comes with it are there; then force is held back
  await page.drawings();
  page.hold("force");
  const told: unknown[] = [];
  const ondataissue = vi.fn();
  const layout = failing[0][1];
  const onlayout = (now: unknown) => void told.push(now);
  const graph = await page.loadingGraph({ layout, onlayout, ondataissue });
  leaving.push(() => void graph.leave());
  await ticks();
  expect(told).toEqual([]);
  await page.arrive("force");
  await vi.waitFor(() => expect(told).toEqual(["force"]));
  expect(kindsOf(ondataissue)).toEqual(["failed-layout"]);
});

// A guard: it holds as long as the layouts come with the drawing
test("a layout that was loaded once is there at once, also for another graph of the page", async () => {
  const { page, told, change } = await cold();
  await change({ layout: "hierarchy" });
  await vi.waitFor(() => expect(told).toEqual(["radial", "hierarchy"]));
  await change({ layout: "radial" });
  await change({ layout: "hierarchy" });
  expect(told).toEqual(["radial", "hierarchy", "radial", "hierarchy"]);

  const others: unknown[] = [];
  const onlayout = (now: unknown) => void others.push(now);
  const second = await page.drawnGraph({ layout: "grid", onlayout });
  leaving.push(() => void second.leave());
  await vi.waitFor(() => expect(others).toEqual(["grid"]));
  await second.change({ layout: "hierarchy" });
  page.flushSync();
  expect(others).toEqual(["grid", "hierarchy"]);
});

test("a layout that cannot be loaded leaves the picture, tells the developer, and is asked for again", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { page, graph, told, change } = await cold();
  page.fail("hierarchy");
  await change({ layout: "hierarchy" });
  await ticks();
  page.flushSync();
  expect({ moves: moves(graph), busy: busy(), told }).toEqual({
    moves: [],
    busy: "false",
    told: ["radial"],
  });
  expect(logged.mock.calls).toEqual([
    [expect.stringMatching(/^SvelteKG: /), expect.anything()],
  ]);
  page.mend("hierarchy");
  await change({ layout: "radial" });
  await change({ layout: "hierarchy" });
  await vi.waitFor(() => expect(told).toEqual(["radial", "hierarchy"]));
});

// As when the drawing cannot be loaded, but that the next graph asks again
test("a first layout that cannot be loaded is told of as a drawing that cannot be, until the next try", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const page = await coldPage();
  page.fail("radial");
  const graph = await page.loadingGraph({ layout: "radial" });
  leaving.push(() => void graph.leave());
  const failed = "The graph could not be drawn.";
  expect(await screen.findByText(failed)).toBeTruthy();
  expect(logged).toHaveBeenCalledTimes(1);
  page.mend("radial");
  graph.graph.relayout();
  await vi.waitFor(() => expect(graph.since().join()).toContain("show "));
  expect(screen.queryByText(failed)).toBeNull();
});
