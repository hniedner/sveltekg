// A graph that is drawn while it is hidden, as on a tab that is not open, and then seen. With a real drawing:
// site/browser/first-size.spec.ts
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// Too wide for a narrow view side by side
const nodes = ["a", "b", "c", "d"].map((id) => ({
  id,
  label: `${id} with a name that is long`,
}));
const edges = ["b>a", "c>b", "d>c"].map((edge) => {
  const [source, target] = edge.split(">");
  return { source, target };
});
const HIERARCHY = { nodes, edges, layout: "hierarchy" } as const;

type Graph = Awaited<ReturnType<typeof drawnGraph>>;
const form = ({ spot }: Graph) => {
  const all = nodes.map(({ id }) => spot(id)!);
  const long = (axis: "x" | "y") =>
    Math.max(...all.map((at) => at[axis])) -
    Math.min(...all.map((at) => at[axis]));
  return long("x") > long("y") ? "side by side" : "one column";
};

const HIDDEN = { width: 0, height: 0 };
const LAID_OUT = ["show a b c d", "fit"];

// With the time that a size must stay under the test's hand
async function hidden(
  view = HIDDEN,
  props: Parameters<typeof drawnGraph>[0] = HIERARCHY,
  still = false,
) {
  const it = await drawnGraph(props, { view, still });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const open = (steps: [width: number, height: number][], each = 16) =>
    it.after(() =>
      steps.forEach(([width, height]) => {
        it.resize(width, height);
        vi.advanceTimersByTime(each);
      }),
    );
  // A size is at rest after a while and two frames
  const wait = () =>
    it.after(() => {
      vi.advanceTimersByTime(1000);
      it.frame();
      it.frame();
    });
  return { ...it, open, wait };
}

test("laid out while it is hidden, it is laid out for the first size it has, once", async () => {
  const it = await hidden();
  // For the usual view
  expect(form(it)).toBe("side by side");
  expect([...it.open([[0, 0]]), ...it.wait()]).toEqual([]);
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual(LAID_OUT);
  expect(form(it)).toBe("one column");
  // Now the user has seen it
  expect([...it.open([[1280, 720]]), ...it.wait()]).toEqual([]);
  expect(form(it)).toBe("one column");
});

test.each([
  ["hidden", HIDDEN],
  ["seen at its first few pixels", { width: 6, height: 480 }],
])(
  "%s, and opened in steps, it is laid out once, for the size at which it stays",
  async (_, first) => {
    const it = await hidden(first);
    const steps = [6, 60, 200, 700, 1280].map((width): [number, number] => [
      width,
      480,
    ]);
    expect(it.open(steps)).toEqual([]);
    expect(it.wait()).toEqual(LAID_OUT);
    expect(form(it)).toBe("side by side");
    expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
  },
);

test("seen from the start, it is laid out once", async () => {
  const it = await hidden({ width: 300, height: 480 });
  expect(form(it)).toBe("one column");
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
});

test("hidden after it was seen, it stays as it is, and grows as in the view it had", async () => {
  const it = await hidden();
  it.open([[300, 480]]);
  it.wait();
  expect([...it.open([[0, 0]]), ...it.wait()]).toEqual([]);
  await it.change({
    nodes: [...nodes, { id: "e", label: "e" }],
    edges: [...edges, { source: "e", target: "a" }],
  });
  expect(it.since()).not.toContain("fit");
  while (it.waiting()) it.frame();
  expect(form(it)).toBe("one column");
  // The nodes go on to their places
  const asked = [...it.open([[300, 480]]), ...it.wait()];
  expect(asked.filter((what) => !what.startsWith("place"))).toEqual([]);
});

test("the last node that is flown to while the graph is hidden is where the view goes once it is seen", async () => {
  const it = await hidden();
  it.after(() => it.graph.flyTo("b"));
  it.after(() => it.graph.flyTo("d"));
  it.open([[300, 480]]);
  // Without a glide: the view is seen there from the first frame, and does not leave it
  expect(it.wait()).toEqual([...LAID_OUT, "jump to d"]);
  // Done, and not again with the next change
  expect(it.after(() => it.graph.zoomIn())).toEqual(["zoom 1"]);
});

const FIRST = { width: 1280, height: 720 };

// Seen at rest, then hidden. Answers with what the drawing hears once it is seen again in another size
async function seenAgain(ask: (graph: Graph["graph"]) => void) {
  const it = await hidden(FIRST, {
    ...HIERARCHY,
    layout: ({ nodes }) => rowOf(nodes),
  });
  for (const size of [
    [1280, 720],
    [0, 0],
  ] as [number, number][]) {
    it.open([size]);
    it.wait();
  }
  it.after(() => ask(it.graph));
  return [...it.open([[300, 480]]), ...it.wait()];
}

test.each<[string, (graph: Graph["graph"]) => void]>([
  ["no nodes", (graph) => graph.fitNodes([])],
  ["nodes that are not there", (graph) => graph.fitNodes(["x", "y"])],
  ["a node that is not there", (graph) => graph.flyTo("x")],
])(
  "asked for %s while it is hidden, the view is where it was when it is seen again",
  async (_, ask) => {
    expect(await seenAgain(ask)).toEqual([]);
  },
);

test("asked for no nodes, the view still goes where it was sent before", async () => {
  const heard = await seenAgain((graph) => {
    graph.flyTo("d");
    graph.fitNodes([]);
  });
  expect(heard).toEqual(["fit", "jump to d"]);
});

// Each in an update of its own
const inTurn =
  (...asks: ((graph: Graph["graph"]) => void)[]) =>
  (graph: Graph["graph"]) =>
    asks.forEach((ask) => {
      ask(graph);
      flushSync();
    });

test.each<[string, (graph: Graph["graph"]) => void]>([
  ["a node", (graph) => graph.flyTo("x")],
  ["nodes", (graph) => graph.fitNodes(["x"])],
])(
  "asked for %s that are not there, the view still goes where it was sent before, with the steps since",
  async (_, ask) => {
    const heard = await seenAgain(
      inTurn(
        (graph) => graph.flyTo("d"),
        ask,
        (graph) => graph.zoomIn(),
      ),
    );
    expect(heard).toEqual(["fit", "jump to d", "zoom 1 at once"]);
  },
);

test("a step closer that is asked for before the first look is done also if nodes that are not there are asked for after it", async () => {
  const it = await hidden();
  it.after(() =>
    inTurn(
      (graph) => graph.zoomIn(),
      (graph) => graph.fitNodes(["x"]),
    )(it.graph),
  );
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([
    ...LAID_OUT,
    "zoom 1 at once",
  ]);
});

test("a node that comes while the graph is hidden is where the view goes, and not where it was sent before", async () => {
  const it = await hidden();
  it.after(() =>
    inTurn(
      (graph) => graph.flyTo("d"),
      (graph) => graph.flyTo("z"),
    )(it.graph),
  );
  await it.change({ nodes: [...nodes, { id: "z", label: "z" }] });
  it.since();
  const heard = [...it.open([[300, 480]]), ...it.wait()];
  expect(heard.at(-1)).toMatch(/^(jump|glide) to z$/);
});

test("the view goes to a node whose id is the empty text", async () => {
  const it = await hidden(FIRST, {
    ...HIERARCHY,
    nodes: [...nodes, { id: "", label: "none" }],
  });
  expect(it.after(() => it.graph.flyTo(""))).toEqual(["glide to "]);
});

test("a step closer that was asked for while it is hidden is over once the view is sent to some nodes", async () => {
  const heard = await seenAgain((graph) => {
    graph.zoomIn();
    flushSync();
    graph.fitNodes(["a", "b"]);
    flushSync();
  });
  expect(heard).toEqual(["fit", "fit a b at once"]);
});
// None of the first nodes: another graph
const others = nodes.map(({ id, label }) => ({
  id: id === "d" ? id : `${id}2`,
  label,
}));

const LATE = { id: "z", label: "z" };
test.each([
  ["a node of data that change after that", "d", others, []],
  ["a node that comes after that", "z", [...nodes, LATE], edges],
])(
  "flown to while the graph is hidden, %s is where the view glides from the whole once it is seen: it was not there",
  async (_, id, later, more) => {
    const it = await hidden(FIRST);
    it.open([[1280, 720]]);
    it.wait();
    it.open([[0, 0]]);
    it.wait();
    it.after(() => it.graph.flyTo(id));
    await it.change({ nodes: later, edges: more });
    it.since();
    const heard = [...it.open([[1280, 720]]), ...it.wait()];
    expect(heard.slice(-2)).toEqual(["fit", `glide to ${id}`]);
  },
);

test.each([
  ["a panel that opens", { width: 6, height: 480 }],
  ["a view that is narrower at first", { width: 1100, height: 480 }],
])(
  "%s: the node that is flown to before its size is at rest is where the view goes then",
  async (_, first) => {
    const it = await hidden(first);
    expect(it.after(() => it.graph.flyTo("d"))).toEqual(["glide to d"]);
    it.open([
      [700, 480],
      [1280, 480],
    ]);
    expect(it.wait()).toEqual([...LAID_OUT, "jump to d"]);
    expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
  },
);

test("laid out anew just after the view has another size, it is laid out for that, once", async () => {
  const it = await hidden({ width: 1280, height: 720 });
  it.open([[1280, 720]]);
  it.wait();
  expect(form(it)).toBe("side by side");
  it.open([[300, 480]]);
  expect(it.after(() => it.graph.relayout())).toEqual(LAID_OUT);
  expect(form(it)).toBe("one column");
  expect(it.wait()).toEqual([]);
});

// As where the application's own effect, which runs after the graph's, sets the size
test("laid out anew in the same step in which the view gets another size, it is laid out for that, and for none that it gets later", async () => {
  const it = await hidden({ width: 1280, height: 720 });
  it.open([[1280, 720]]);
  it.wait();
  it.after(() => it.graph.relayout());
  it.resize(300, 480);
  await Promise.resolve();
  expect(it.wait()).toEqual(LAID_OUT);
  expect(form(it)).toBe("one column");
  it.after(() => it.graph.relayout());
  await Promise.resolve();
  expect([...it.open([[1280, 720]]), ...it.wait()]).toEqual([]);
  expect(form(it)).toBe("one column");
});

test("laid out anew while the view is on its way to another size, it is so again once that is at rest", async () => {
  const it = await hidden({ width: 1280, height: 720 });
  it.open([[1280, 720]]);
  it.wait();
  it.open([[1200, 720]]);
  expect(it.after(() => it.graph.relayout())).toEqual(LAID_OUT);
  it.after(() => it.graph.flyTo("d"));
  expect(it.open([[300, 480]])).toEqual([]);
  expect(it.wait()).toEqual([...LAID_OUT, "jump to d"]);
  expect(form(it)).toBe("one column");
});

test("a zoom that is asked for while the graph is hidden and settles out of sight is done once, after both", async () => {
  const it = await hidden(HIDDEN, { ...HIERARCHY, layout: "force" }, true);
  expect(it.after(() => it.graph.zoomIn())).toEqual([]);
  // The same graph in other objects: it is drawn once more
  await it.change({ nodes: [...nodes] });
  await it.change({ nodes: [...nodes] });
  it.open([[300, 480]]);
  it.wait();
  it.since();
  while (it.waiting()) it.frame();
  expect(it.since()).toEqual(["place arrived at once", "zoom 1 at once"]);
});

// What comes of a picture and of what was asked for in it, once a size is at rest. Whether anybody could look at it is a
// matter of the size it was drawn in, and of a layout of the application's own that has yet to answer:
// - laid out: again, for that size, and shown whole; then what was asked for
// - whole: as it was laid out, but shown whole again, and then what was asked for
// Both without a glide, which would show the whole first where the view had gone already
// - stays: also where the view is; a view that is whole is fitted into the new size by the drawing itself
type Outcome = "laid out" | "whole" | "stays";
const [LAID, WHOLE, STAYS] = ["laid out", "whole", "stays"] as const;
type Outcomes = readonly [nothing: Outcome, flight: Outcome, step: Outcome];
type BySize = Record<"other" | "alike", Outcomes>;
const DRAWN: Record<string, Record<"named" | "own" | "awaited", BySize>> = {
  "without a size": {
    named: { other: [LAID, LAID, LAID], alike: [LAID, LAID, LAID] },
    own: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, WHOLE, WHOLE] },
    awaited: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, WHOLE, WHOLE] },
  },
  "in a size on its way": {
    named: { other: [LAID, LAID, LAID], alike: [STAYS, STAYS, STAYS] },
    own: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, STAYS, STAYS] },
    awaited: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, STAYS, STAYS] },
  },
  "in a size at rest": {
    named: { other: [STAYS, STAYS, STAYS], alike: [STAYS, STAYS, STAYS] },
    own: { other: [STAYS, STAYS, STAYS], alike: [STAYS, STAYS, STAYS] },
    awaited: { other: [STAYS, STAYS, STAYS], alike: [STAYS, STAYS, STAYS] },
  },
  // The user has seen it: what was asked for since was done where nobody saw it. A step closer stays one
  "at rest, and hidden since": {
    named: { other: [STAYS, WHOLE, STAYS], alike: [STAYS, WHOLE, STAYS] },
    own: { other: [STAYS, WHOLE, STAYS], alike: [STAYS, WHOLE, STAYS] },
    awaited: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, WHOLE, WHOLE] },
  },
  // For the size it had before
  "of other data while it was hidden": {
    named: { other: [LAID, LAID, LAID], alike: [STAYS, WHOLE, WHOLE] },
    own: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, WHOLE, WHOLE] },
    awaited: { other: [STAYS, WHOLE, WHOLE], alike: [STAYS, WHOLE, WHOLE] },
  },
};

const ASKED = {
  nothing: { ask: () => undefined, heard: [], again: [] },
  "a flight": {
    ask: ({ graph }: Graph) => graph.flyTo("d"),
    heard: ["glide to d"],
    again: ["jump to d"],
  },
  "a step closer": {
    ask: ({ graph }: Graph) => graph.zoomIn(),
    heard: ["zoom 1"],
    again: ["zoom 1 at once"],
  },
};
const SIZES: Record<string, [width: number, height: number]> = {
  other: [300, 480],
  // As a scrollbar comes or goes
  alike: [1250, 720],
};

const rowOf = (ids: readonly { id: string }[]) =>
  new Map(ids.map(({ id }, x) => [id, { x: 100 * x, y: 0 }]));

function layoutOf(name: string) {
  const answers: (() => void)[] = [];
  const own = vi.fn<LayoutFunction>(({ nodes }) =>
    name === "own"
      ? rowOf(nodes)
      : new Promise((done) => answers.push(() => done(rowOf(nodes)))),
  );
  const answer = async () => {
    answers.forEach((each) => each());
    for (let i = 0; i < 9; i += 1) await Promise.resolve();
    flushSync();
  };
  return {
    layout: name === "named" ? ("hierarchy" as const) : own,
    own,
    answer,
  };
}

const ALL = Object.entries(DRAWN).flatMap(([drawn, layouts]) =>
  Object.entries(layouts).flatMap(([layout, sizes]) =>
    Object.entries(sizes).flatMap(([size, outcomes]) =>
      Object.entries(ASKED).map(([asked, how], i) => ({
        ...{ drawn, layout, size, asked, how },
        outcome: outcomes[i],
      })),
    ),
  ),
);

test.each(ALL)(
  "drawn $drawn, by a layout that is $layout, and $asked asked for: $outcome with the $size size",
  async ({ drawn, layout: name, size, how, outcome }) => {
    const { layout, own, answer } = layoutOf(name);
    const isUnsized = drawn === "without a size";
    const isOther = drawn === "of other data while it was hidden";
    const it = await hidden(isUnsized ? HIDDEN : FIRST, {
      ...HIERARCHY,
      layout,
    });
    if (!isUnsized && drawn !== "in a size on its way") {
      it.open([[1280, 720]]);
      it.wait();
    }
    if (drawn.includes("hidden")) {
      it.open([[0, 0]]);
      it.wait();
    }
    if (isOther) await it.change({ nodes: others, edges: [] });
    const ids = (isOther ? others : nodes).map(({ id }) => id).join(" ");
    expect(it.after(() => how.ask(it))).toEqual(how.heard);
    const heard = [...it.open([SIZES[size]]), ...it.wait()];
    // What stands for a layout that has yet to answer is behind a notice
    const again = name === "awaited" ? how.heard : how.again;
    const before = {
      [LAID]: [`show ${ids}`, "fit", ...again],
      [WHOLE]: ["fit", ...again],
      [STAYS]: [],
    };
    expect(heard).toEqual(before[outcome]);
    if (name === "named") return;
    // The application is asked once for each graph
    expect(own).toHaveBeenCalledTimes(isOther ? 2 : 1);
    if (name === "own") return;
    await answer();
    expect(it.since()).toEqual([`show ${ids}`, "fit", ...how.heard]);
  },
);

test.each(["named", "own"])(
  "a layout that is %s takes the place of one that has not answered: the flight on what stood for it is made once more, and once",
  async (name) => {
    const it = await hidden(FIRST, {
      ...HIERARCHY,
      layout: layoutOf("awaited").layout,
    });
    it.open([[1280, 720]]);
    it.wait();
    it.after(() => it.graph.flyTo("d"));
    await it.change({ layout: layoutOf(name).layout });
    expect(it.since()).toEqual([...LAID_OUT, "glide to d"]);
    it.after(() => it.graph.relayout());
    expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
  },
);

const fly = (id: string) => (graph: Graph["graph"]) => graph.flyTo(id);
const closer = (graph: Graph["graph"]) => graph.zoomIn();
test.each([
  ["alone", [fly("z")], ["glide to z"]],
  ["after one to a node that is there", [fly("d"), fly("z")], ["glide to z"]],
  ["with a step closer", [fly("z"), closer], ["glide to z", "zoom 1"]],
])(
  "a flight to a node that comes only after the layout has answered out of sight is made once the graph is seen: %s",
  async (_, asks, flight) => {
    const { layout, answer } = layoutOf("awaited");
    const it = await hidden(HIDDEN, { ...HIERARCHY, layout });
    it.after(() => inTurn(...asks)(it.graph));
    await answer();
    await it.change({ nodes: [...nodes, LATE] });
    await answer();
    it.since();
    const heard = [...it.open([[300, 480]]), ...it.wait()];
    expect(heard.filter((what) => !what.startsWith("place"))).toEqual([
      "fit",
      ...flight,
    ]);
  },
);

// In one step, as from one handler
const atOnce =
  (...asks: ((graph: Graph["graph"]) => void)[]) =>
  (graph: Graph["graph"]) =>
    asks.forEach((ask) => ask(graph));
const fitSome =
  (...ids: string[]) =>
  (graph: Graph["graph"]) =>
    graph.fitNodes(ids);

test.each([
  ["a node", fly("d"), fitSome("x"), "jump to d"],
  ["nodes", fitSome("a", "b"), fly("x"), "fit a b at once"],
])(
  "asked for %s and at once for what is not there, while it is hidden, the view goes to the first when it is seen",
  async (_, first, unknown, move) => {
    expect(await seenAgain(atOnce(first, unknown))).toEqual(["fit", move]);
  },
);

// Seen and hidden. Asks, then a node arrives, then asks again. Answers with what is done once it is seen
async function askedAround(
  before: (graph: Graph["graph"]) => void,
  since: (graph: Graph["graph"]) => void,
) {
  const it = await hidden(FIRST);
  it.open([[1280, 720]]);
  it.wait();
  it.open([[0, 0]]);
  it.wait();
  it.after(() => before(it.graph));
  await it.change({ nodes: [...nodes, LATE], edges });
  it.after(() => since(it.graph));
  it.since();
  const heard = [...it.open([[1280, 720]]), ...it.wait()];
  // The nodes go on to their places meanwhile
  return heard.filter((what) => !what.startsWith("place"));
}

test("a node that came while the graph is hidden is still where the view goes after a call for one that is not there", async () => {
  expect(await askedAround(fly("z"), fly("x"))).toEqual(["fit", "glide to z"]);
});

test("of two flights asked at once while it is hidden, the later one wins once its node has come", async () => {
  expect(
    await askedAround(atOnce(fly("d"), fly("z")), () => undefined),
  ).toEqual(["fit", "glide to z"]);
});

const unknown = Array.from({ length: 10 }, (_, i) => fly(`x${i}`));
const toNone = Array.from({ length: 10 }, () => fitSome());
test.each([
  ["flights to nodes that are not there", fly("z"), inTurn(...unknown)],
  ["calls without a node", atOnce(fly("z"), ...toNone), () => undefined],
])(
  "a node that came while the graph is hidden is still where the view goes after many %s",
  async (_, before, since) => {
    expect(await askedAround(before, since)).toEqual(["fit", "glide to z"]);
  },
);

test("a step closer is over with a fit to some nodes, also where a flight is asked for in the same step as that", async () => {
  const heard = await seenAgain(
    inTurn(closer, atOnce(fitSome("a", "b"), fly("d"))),
  );
  expect(heard).toEqual(["fit", "jump to d"]);
});

// On what stands for a layout that has yet to answer; then, in one step, another layout and what `since` asks
async function layoutChanged(
  before: (graph: Graph["graph"]) => void,
  since: (graph: Graph["graph"]) => void,
) {
  const it = await hidden(FIRST, {
    ...HIERARCHY,
    layout: layoutOf("awaited").layout,
  });
  it.open([[1280, 720]]);
  it.wait();
  it.after(() => before(it.graph));
  return it.after(() => {
    it.set({ layout: layoutOf("own").layout });
    since(it.graph);
  });
}

test.each([
  ["nodes", fitSome("x")],
  ["a node", fly("x")],
])(
  "another layout in place of one that has not answered, with a call for %s not there: the flight asked before is made on it",
  async (_, unknown) => {
    expect(await layoutChanged(fly("d"), unknown)).toEqual([
      ...LAID_OUT,
      "glide to d",
    ]);
  },
);

test("another layout in place of one that has not answered, with nodes that are there: they take the place of the flight asked before", async () => {
  expect(await layoutChanged(fly("d"), fitSome("a", "b"))).toEqual([
    ...LAID_OUT,
    "fit a b",
  ]);
});

test("another layout in place of one that has not answered, with a step closer: it is done after the fit asked before", async () => {
  expect(await layoutChanged(fitSome("a", "b"), closer)).toEqual([
    ...LAID_OUT,
    "fit a b",
    "zoom 1",
  ]);
});

// More calls than are kept
const often = Array.from({ length: 12 }, (_, i) => fly(i % 2 ? "c" : "d"));

test("a step that a fit to some nodes has cancelled does not come back after many flights, out of sight", async () => {
  expect(await seenAgain(atOnce(closer, fitSome("a", "b"), ...often))).toEqual([
    "fit",
    "jump to c",
  ]);
});

test("a step that a fit to some nodes has cancelled does not come back after many flights in one step, in sight", async () => {
  const it = await hidden(FIRST);
  it.open([[1280, 720]]);
  it.wait();
  const ask = atOnce(closer, fitSome("a", "b"), ...often);
  expect(it.after(() => ask(it.graph))).toEqual(["glide to c"]);
});

test.each([
  ["before a fit to it is over with that", [closer, fitSome("z")], []],
  ["after a fit to it is done after that", [fitSome("z"), closer], [1]],
])(
  "while nodes settle out of sight without being shown, a node comes: a step closer that was asked for %s",
  async (_, asks, steps) => {
    const it = await hidden(HIDDEN, { ...HIERARCHY, layout: "force" }, true);
    it.after(() => inTurn(...asks)(it.graph));
    await it.change({ nodes: [...nodes, LATE] });
    it.since();
    const heard = [...it.open([[300, 480]]), ...it.wait()];
    while (it.waiting()) it.frame();
    heard.push(...it.since());
    // In the picture for the size that stays
    const last = heard.slice(heard.lastIndexOf("show a b c d z"));
    expect(last.filter((what) => /^(fit .|zoom)/.test(what))).toEqual([
      expect.stringMatching(/^fit z/),
      ...steps.map((step) => `zoom ${step} at once`),
    ]);
  },
);

test("a graph that is taken away before its size is at rest is not laid out again", async () => {
  const it = await hidden();
  it.open([[300, 480]]);
  it.leave();
  it.since();
  expect(it.wait()).toEqual([]);
});
