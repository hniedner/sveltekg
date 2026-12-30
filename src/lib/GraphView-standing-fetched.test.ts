// While a layout is not there, being loaded or not to be had, only the arrangement waits: the drawing shows the data,
// filters and styles of now. When a layout is asked for again. Until it is there: GraphView-fetched.test.ts
import { screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  busy,
  chain,
  circle,
  cold,
  edgesOf,
  kindsOf,
  leaveAll,
  leaving,
  lung,
  moves,
  names,
  star,
  type Graph,
  type Props,
} from "../../test/cold-graph.ts";
import { coldPage, ticks } from "../../test/held-layouts.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(async () => {
  vi.useRealTimers();
  await leaveAll();
});

const quiet = () =>
  vi.spyOn(console, "error").mockImplementation(() => undefined);

type Cold = Awaited<ReturnType<typeof cold>>;

/** The layout asked for is hierarchy, which does not come: it is still on its way, or it could not be loaded */
const STATES = {
  "while a layout loads": async ({ page, change }: Cold) => {
    page.hold("hierarchy");
    await change({ layout: "hierarchy" });
  },
  "after a layout could not be loaded": async ({ page, change }: Cold) => {
    page.fail("hierarchy");
    await change({ layout: "hierarchy" });
    await ticks();
    page.flushSync();
  },
};
type State = keyof typeof STATES;

async function without(state: State, props: Props = {}) {
  const logged = quiet();
  const it = await cold(props);
  await STATES[state](it);
  it.graph.since();
  return { ...it, logged };
}

// The names of the entries of the graph as text, which is opened for it
function textNames(flush: () => void): string[] {
  const box = document.querySelector("details")!;
  box.open = true;
  box.dispatchEvent(new Event("toggle"));
  flush();
  return [...box.querySelectorAll(".skg-item > bdi")].map((name) =>
    name.textContent.trim(),
  );
}

const typed = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
  { id: "c", label: "Chest", type: "region" },
];
const FILTERS: [string, Props][] = [
  ["showNode", { showNode: ({ id }) => id !== "c" }],
  ["hidden", { hidden: { node: ["region"] } }],
];

test.each(
  (Object.keys(STATES) as State[]).flatMap((state) =>
    FILTERS.map(([filter, props]) => [state, filter, props] as const),
  ),
)(
  "%s, what %s hides leaves the drawing with the update that brings it, as it leaves the text",
  async (state, _, props) => {
    const { page, graph, change } = await without(state, { nodes: typed });
    await change(props);
    expect({
      drawn: graph.shown(),
      text: textNames(page.flushSync),
    }).toEqual({ drawn: ["a", "b"], text: ["Heart", "Organ"] });
  },
);

test.each<[string, (graph: Graph) => unknown, Props, unknown]>([
  [
    "a new node is drawn",
    (graph) => graph.shown(),
    { nodes: [...names("a b c"), lung] },
    ["a", "b", "c", "d"],
  ],
  [
    "another colour is drawn",
    (graph) => graph.styled().nodes[0].color,
    { nodeStyle: () => ({ color: "#123456" }) },
    "#123456",
  ],
])(
  "while a layout loads, %s with the update that brings it, and nothing is told of a layout",
  async (_, drawn, props, expected) => {
    const { graph, told, change } = await without("while a layout loads");
    await change(props);
    expect({ drawn: drawn(graph), busy: busy(), told }).toEqual({
      drawn: expected,
      busy: "true",
      told: ["radial"],
    });
  },
);

type Methods = Graph["graph"];
const METHODS: [string, string, (graph: Methods) => void][] = [
  ["fit()", "fit", (graph) => graph.fit()],
  ["zoomIn()", "zoom 1", (graph) => graph.zoomIn()],
  ["zoomOut()", "zoom -1", (graph) => graph.zoomOut()],
  ["flyTo()", "glide to b", (graph) => graph.flyTo("b")],
  ["fitNodes()", "fit a b", (graph) => graph.fitNodes(["a", "b"])],
];

test.each(METHODS)(
  "after a layout could not be loaded, %s is done at once on the picture there is, once, and asks for no layout",
  async (_, done, ask) => {
    const { page, graph } = await without("after a layout could not be loaded");
    ask(graph.graph);
    page.flushSync();
    await ticks();
    page.flushSync();
    expect({
      moves: moves(graph),
      requests: page.requests("hierarchy"),
    }).toEqual({ moves: [done], requests: 1 });
  },
);

test.each(METHODS)(
  "%s asked for while a layout loads is done once, on the picture there is, when that load fails",
  async (_, done, ask) => {
    const { page, graph, arrive } = await without("while a layout loads");
    page.fail("hierarchy");
    ask(graph.graph);
    page.flushSync();
    const meanwhile = moves(graph);
    await arrive("hierarchy");
    expect({
      meanwhile,
      moves: moves(graph),
      requests: page.requests("hierarchy"),
    }).toEqual({ meanwhile: [], moves: [done], requests: 1 });
  },
);

test("relayout() asked for while a layout loads lays out with the layout that stands in when that load fails", async () => {
  const { page, graph, told, arrive } = await without("while a layout loads");
  page.fail("hierarchy");
  graph.graph.relayout();
  page.flushSync();
  await arrive("hierarchy");
  expect({
    moves: moves(graph),
    busy: busy(),
    told,
    requests: page.requests("hierarchy"),
  }).toEqual({
    moves: ["show a b c", "fit"],
    busy: "false",
    told: ["radial"],
    requests: 1,
  });
});

test("relayout() after a layout could not be loaded asks for it again, and where that fails too lays out with the one that stands in", async () => {
  const { page, graph, logged } = await without(
    "after a layout could not be loaded",
  );
  graph.graph.relayout();
  page.flushSync();
  await ticks();
  page.flushSync();
  expect({
    moves: moves(graph),
    busy: busy(),
    requests: page.requests("hierarchy"),
    lines: logged.mock.calls.length,
  }).toEqual({
    moves: ["show a b c", "fit"],
    busy: "false",
    requests: 2,
    lines: 2,
  });
});

// Guards: the picture is there to be taken
test.each(Object.keys(STATES) as State[])(
  "a picture asked for %s is answered once it is known that the layout is not to be had",
  async (state) => {
    const { page, graph } = await without(state);
    page.fail("hierarchy");
    const picture = graph.graph.toPng();
    page.flushSync();
    if (state === "while a layout loads") await page.arrive("hierarchy");
    await expect(picture).resolves.toBeInstanceOf(Blob);
    expect(page.requests("hierarchy")).toBe(1);
  },
);

// A size that has come to rest, which was not at rest when the graph was laid out
function resize({ graph, page }: Cold, width: number, height: number) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  graph.resize(width, height);
  vi.advanceTimersByTime(1000);
  // In a short frame a force layout gets one step further
  graph.frame(16, true);
  graph.frame(16, true);
  page.flushSync();
  vi.useRealTimers();
}

test.each<[string, (it: Cold) => unknown]>([
  ["new data", ({ change }) => change({ nodes: [...names("a b c"), lung] })],
  [
    "another style",
    ({ change }) => change({ nodeStyle: () => ({ color: "#123456" }) }),
  ],
  ["a filter", ({ change }) => change({ showNode: ({ id }) => id !== "c" })],
  [
    "the same options in another object",
    ({ change }) => change({ layoutOptions: {} }),
  ],
  ["fit()", ({ graph }) => graph.graph.fit()],
  ["zoomIn()", ({ graph }) => graph.graph.zoomIn()],
  ["a resize", (it) => resize(it, 300, 480)],
])(
  "a layout that could not be loaded is not asked for again by %s",
  async (_, happens) => {
    const it = await without("after a layout could not be loaded");
    await happens(it);
    it.page.flushSync();
    await ticks();
    // Nodes may be on their way as after any change
    while (it.graph.waiting()) it.graph.frame(1000);
    expect({
      requests: it.page.requests("hierarchy"),
      lines: it.logged.mock.calls.length,
      busy: busy(),
    }).toEqual({ requests: 1, lines: 1, busy: "false" });
  },
);

// Guards: these ask again as long as anything does
test.each<[string, (it: Cold) => Promise<unknown> | void]>([
  [
    "another layout",
    async ({ change }) => {
      await change({ layout: "grid" });
      await change({ layout: "hierarchy" });
    },
  ],
  [
    "other options",
    ({ change }) => change({ layoutOptions: { direction: "LR" } }),
  ],
  ["relayout()", ({ graph }) => graph.graph.relayout()],
])(
  "a layout that could not be loaded is asked for again by %s",
  async (_, happens) => {
    const it = await without("after a layout could not be loaded");
    it.page.mend("hierarchy");
    await happens(it);
    it.page.flushSync();
    await vi.waitFor(() => expect(it.told.at(-1)).toBe("hierarchy"));
    expect(it.page.requests("hierarchy")).toBe(2);
  },
);

test.each<[string, () => unknown]>([
  [
    "throws",
    () => {
      throw new Error("none");
    },
  ],
  ["rejects", () => Promise.reject(new Error("none"))],
])(
  "an own layout that %s after it has drawn, where force cannot be loaded, leaves the picture and asks once",
  async (_, fails) => {
    const logged = quiet();
    let isFailing = false;
    const layout = ((data) =>
      isFailing
        ? fails()
        : new Map(
            data.nodes.map(({ id }, i) => [id, { x: 100 * i, y: 50 * i }]),
          )) as LayoutFunction;
    const ondataissue = vi.fn();
    const { page, graph, change } = await cold({ layout, ondataissue });
    const spots = () => ["a", "b", "c"].map((id) => graph.spot(id));
    const before = spots();
    // It ends by itself, should the graph ask for ever
    page.fail("force", 5);
    isFailing = true;
    await change({ nodes: [...names("a b c"), lung] });
    for (let i = 0; i < 3; i += 1) await ticks();
    page.flushSync();
    expect({
      requests: page.requests("force"),
      lines: logged.mock.calls.length,
      shown: graph.shown(),
      spots: spots(),
      busy: busy(),
      issues: kindsOf(ondataissue),
    }).toEqual({
      requests: 1,
      lines: 1,
      shown: ["a", "b", "c", "d"],
      spots: before,
      busy: "false",
      issues: ["failed-layout"],
    });
  },
);

test("an own layout that failed and answers the next data, while force is still on its way, ends the wait for it", async () => {
  quiet();
  let isFailing = false;
  const layout: LayoutFunction = (data) => {
    if (isFailing) throw new Error("none");
    return new Map(data.nodes.map(({ id }, i) => [id, { x: 100 * i, y: 0 }]));
  };
  const { page, graph, change } = await cold({ layout });
  page.hold("force");
  isFailing = true;
  await change({ nodes: [...names("a b c"), lung] });
  await ticks();
  page.flushSync();
  expect(busy()).toBe("true");
  graph.since();
  graph.graph.fit();
  page.flushSync();
  const during = moves(graph);
  isFailing = false;
  await change({ nodes: [...names("a b c"), lung, { id: "e", label: "Eye" }] });
  while (graph.waiting()) graph.frame(1000);
  await ticks();
  page.flushSync();
  expect({ during, busy: busy() }).toEqual({ during: [], busy: "false" });
  expect(moves(graph).some((one) => one.startsWith("fit"))).toBe(true);
});

test("an own layout that fails on the first picture, where force cannot be loaded, has the graph say that it could not be drawn", async () => {
  const logged = quiet();
  const page = await coldPage();
  page.fail("force", 5);
  const layout: LayoutFunction = () => {
    throw new Error("none");
  };
  const ondataissue = vi.fn();
  const graph = await page.loadingGraph({ layout, ondataissue });
  leaving.push(() => void graph.leave());
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  for (let i = 0; i < 3; i += 1) await ticks();
  expect({
    requests: page.requests("force"),
    lines: logged.mock.calls.length,
    issues: kindsOf(ondataissue),
  }).toEqual({ requests: 1, lines: 1, issues: ["failed-layout"] });
});

test.each(["is still on its way", "fails"])(
  "the page's first layout, which %s, holds up nothing once the application has changed to grid",
  async (fate) => {
    quiet();
    const page = await coldPage();
    page.hold("radial");
    if (fate === "fails") page.fail("radial");
    const told: unknown[] = [];
    const onlayout = (now: unknown) => void told.push(now);
    const graph = await page.loadingGraph({ layout: "radial", onlayout });
    leaving.push(() => void graph.leave());
    await graph.change({ layout: "grid" });
    if (fate === "fails") await page.arrive("radial");
    for (let i = 0; i < 3; i += 1) await ticks();
    page.flushSync();
    expect({
      told,
      refusal: screen.queryByText("The graph could not be drawn."),
    }).toEqual({ told: ["grid"], refusal: null });
    expect(graph.shown()).toEqual(["a", "b", "c"]);
  },
);

test("data that are emptied while a layout loads that then fails are drawn when they are back with grid", async () => {
  quiet();
  const { page, graph, told, change, arrive } = await without(
    "while a layout loads",
  );
  page.fail("hierarchy");
  await change({ nodes: [], edges: [] });
  await arrive("hierarchy");
  await change({ nodes: names("a b c"), edges: [], layout: "grid" });
  await ticks();
  page.flushSync();
  expect({
    refusal: screen.queryByText("The graph could not be drawn."),
    told,
  }).toEqual({ refusal: null, told: ["radial", "grid"] });
  expect(graph.shown()).toEqual(["a", "b", "c"]);
});

// Too wide for a narrow view side by side
const long = ["a", "b", "c", "d"].map((id) => ({
  id,
  label: `${id} with a name that is long`,
}));

/** Under auto, a graph whose next layout from scratch is another than the one in force, which is not loaded */
const OUTGROWN = {
  "a star that has become a chain": {
    first: star,
    edges: chain.edges,
    then: "hierarchy",
  },
  "a circle, settling in frames, that has become a star": {
    first: circle,
    edges: star.edges,
    then: "radial",
  },
} as const;

async function outgrown(name: keyof typeof OUTGROWN) {
  const { first, edges, then } = OUTGROWN[name];
  const it = await cold({ layout: "auto", nodes: long, edges: first.edges });
  await it.change({ edges });
  it.page.hold(then);
  const drawing = it.graph.create.mock.results[0].value as {
    place: (...asked: unknown[]) => void;
  };
  const placed = vi.spyOn(drawing, "place");
  it.graph.since();
  resize(it, 300, 480);
  return { ...it, then, placed };
}

test.each(Object.keys(OUTGROWN) as (keyof typeof OUTGROWN)[])(
  "a resize that has %s laid out anew while the layout for it loads leaves every node a place, to be dragged",
  async (name) => {
    const { graph, placed, page } = await outgrown(name);
    graph.frame(16, true);
    const events = graph.events();
    const from = graph.spot("b");
    events.onDragStart(long[1], { x: 0, y: 0 }, () => undefined);
    graph.since();
    events.onDrag(long[1], { x: 7, y: 9 });
    page.flushSync();
    expect({
      empty: placed.mock.calls.filter(([places]) => !places).length,
      hasPlace: from !== undefined,
      dragged: graph.since().filter((one) => one.startsWith("put b")),
    }).toEqual({
      empty: 0,
      hasPlace: true,
      dragged: [`put b ${Number(from?.x) + 7} ${Number(from?.y) + 9}`],
    });
  },
);

// As first-size.test.ts has it for a layout that is there
const isOneColumn = ({ spot }: Graph) => {
  const all = long.map(({ id }) => spot(id)!);
  const span = (axis: "x" | "y") =>
    Math.max(...all.map((at) => at[axis])) -
    Math.min(...all.map((at) => at[axis]));
  return span("y") > span("x");
};

// A guard
test("a layout that arrives after a resize is laid out for the new size", async () => {
  const { graph, told, arrive, then } = await outgrown(
    "a star that has become a chain",
  );
  const meanwhile = [...told];
  await arrive(then);
  expect({ meanwhile, told, column: isOneColumn(graph) }).toEqual({
    meanwhile: ["radial"],
    told: ["radial", "hierarchy"],
    column: true,
  });
});

const other = {
  nodes: names("x y z w"),
  edges: edgesOf("y>x", "z>y", "w>z"),
};

test("under auto, another graph that needs a layout that is not there is drawn at once by the one that stood before", async () => {
  const { page, graph, told, change, arrive } = await cold({
    ...star,
    layout: "auto",
  });
  page.hold("hierarchy");
  await change(other);
  const spots = () => other.nodes.map(({ id }) => graph.spot(id));
  const meanwhile = {
    shown: graph.shown(),
    busy: busy(),
    told: [...told],
    spots: spots(),
  };
  await arrive("hierarchy");
  expect(told).toEqual(["radial", "hierarchy"]);
  expect(spots()).not.toEqual(meanwhile.spots);
  // The same graph as radial draws it
  const second = await page.drawnGraph({ ...other, layout: "radial" });
  leaving.push(() => void second.leave());
  expect(meanwhile).toEqual({
    shown: ["x", "y", "z", "w"],
    busy: "true",
    told: ["radial"],
    spots: other.nodes.map(({ id }) => second.spot(id)),
  });
});

const otherAndMore = {
  nodes: names("x y z w v"),
  edges: edgesOf("y>x", "z>y", "w>z", "v>w"),
};

// Guards: what is drawn meanwhile is not to use up what was asked for
test.each<[string, Props, Props, Props]>([
  [
    "new data for the same graph",
    { layout: "radial" },
    { layout: "hierarchy" },
    { nodes: [...names("a b c"), lung] },
  ],
  [
    "another graph under auto",
    { ...star, layout: "auto" },
    other,
    otherAndMore,
  ],
])(
  "zoomIn() waits while %s is drawn by the layout that stands in, and is done once",
  async (_, start, begins, then) => {
    const { page, graph, change, arrive } = await cold(start);
    page.hold("hierarchy");
    await change(begins);
    graph.graph.zoomIn();
    page.flushSync();
    await change(then);
    const zooms = () => moves(graph).filter((one) => one.startsWith("zoom"));
    const meanwhile = zooms();
    await arrive("hierarchy");
    expect({ meanwhile, after: zooms() }).toEqual({
      meanwhile: [],
      after: ["zoom 1"],
    });
  },
);
