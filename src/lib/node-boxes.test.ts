// Nodes that are boxes, `graphStyle.nodeTypes[type].box`, as far as no pixels are needed: what an application's own layout
// is told of their sizes and when it is asked again, what cannot be used, and what a developer is warned of. The note in
// words, the legend and a saved look: node-boxes-words.test.ts. How they are drawn: site/browser/node-boxes.spec.ts
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { styleWith } from "../../test/rules-stage.ts";
import type {
  DataIssue,
  GraphViewProps,
  LayoutFunction,
  LayoutRoom,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const SIZE = 9;
const NAME = "Carcinoma of the urinary bladder";
const nodes = [
  { id: "box", label: NAME, type: "term", code: "C9335" },
  { id: "dot", label: "Organ" },
];
const styleOf = (box: unknown, type: object = {}) =>
  styleWith({ node: { size: SIZE }, nodeTypes: { term: { box, ...type } } });

/** What boxes need may be loaded only when the data have one */
async function loaded() {
  await vi.dynamicImportSettled();
  flushSync();
}

/** A layout of the application's own that keeps what it is told, and puts the nodes so far apart */
function measuring(places = (i: number) => i * 1000) {
  const rooms: (LayoutRoom | undefined)[] = [];
  const edges: number[] = [];
  const layout: LayoutFunction = (data, _options, room) => {
    rooms.push(room);
    edges.push(data.edges.length);
    return new Map(data.nodes.map(({ id }, i) => [id, { x: places(i), y: 0 }]));
  };
  const room = (): LayoutRoom => {
    expect(rooms.at(-1), "the layout got no third argument").toBeDefined();
    return rooms.at(-1)!;
  };
  const size = (id = "box") => room().sizeOf(id);
  return { layout, rooms, edgesGiven: edges, room, size };
}

async function shown(
  graphStyle: object,
  more: Partial<GraphViewProps> = {},
  places?: (i: number) => number,
) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const its = measuring(places);
  const drawn = await drawnGraph({
    ...{ nodes, edges: [], layout: its.layout, graphStyle, ondataissue },
    ...more,
  });
  await loaded();
  const told = () => ondataissue.mock.calls.map(([issue]) => issue);
  return { ...drawn, ...its, told };
}

test("a layout of the application's own is told the size of each node, a box larger than a dot and an unknown id of no size", async () => {
  const { size, room } = await shown(styleOf({}));
  expect(size("dot")).toEqual({ width: 2 * SIZE, height: 2 * SIZE });
  expect(size("nobody")).toEqual({ width: 0, height: 0 });
  // Wider than a dot, no wider than 180 px where nothing is said, and higher than the padding alone
  expect(size().width).toBeGreaterThan(100);
  expect(size().width).toBeLessThanOrEqual(180);
  expect(size().height).toBeGreaterThan(30);
  // What the graph can fill of a view of 1280 by 720
  expect(room().view.width).toBeGreaterThan(1000);
  expect(room().view.width).toBeLessThanOrEqual(1280);
  expect(room().view.height).toBeGreaterThan(500);
  expect(room().view.height).toBeLessThanOrEqual(720);
});

test("the shape and size of a type do nothing for its boxes, a note makes a box higher, a smaller maxWidth narrower", async () => {
  const sizeFor = async (box: object, type: object = {}) => {
    const { size, leave } = await shown(styleOf(box, type));
    const found = size();
    leave();
    return found;
  };
  const plain = await sizeFor({});
  expect(await sizeFor({}, { shape: "triangle", size: 60 })).toEqual(plain);
  expect((await sizeFor({ noteBy: "code" })).height).toBeGreaterThan(
    plain.height,
  );
  expect((await sizeFor({ maxWidth: 80 })).width).toBeLessThanOrEqual(80);
});

test("a box that is hidden counts, and its size is told as any other", async () => {
  const { size } = await shown(styleOf({}), {
    showNode: ({ id }) => id !== "box",
  });
  expect(size().width).toBeGreaterThan(100);
});

test("edges that are all hidden are still given to the layout of a graph with boxes, and none is drawn", async () => {
  const { size, edgesGiven, showing } = await shown(styleOf({}), {
    edges: [{ source: "box", target: "dot" }],
    showEdge: () => false,
  });
  expect(size().width).toBeGreaterThan(100);
  expect(edgesGiven).toEqual([1]);
  expect(showing()[0].edges).toEqual([]);
});

test("the box of the empty type is that of the nodes without a type, and of none whose type is null", async () => {
  const { size } = await shown(
    styleWith({ node: { size: SIZE }, nodeTypes: { "": { box: {} } } }),
    {
      nodes: [
        { id: "box", label: NAME },
        { id: "dot", label: NAME, type: null as unknown as string },
      ],
    },
  );
  expect(size().width).toBeGreaterThan(100);
  expect(size("dot")).toEqual({ width: 2 * SIZE, height: 2 * SIZE });
});

const boxedAt40 = styleOf({ maxWidth: 40 });

const unusable = (field: string, value: unknown) => ({
  ...{ kind: "unusable-style", field: `nodeTypes.term.${field}`, value },
});

test.each<[string, unknown]>([
  ["maxWidth", 39],
  ["maxWidth", 401],
  ["maxWidth", "200"],
  ["maxWidth", Number.NaN],
  ["maxLines", 0],
  ["maxLines", 51],
  ["maxLines", 2.5],
  ["maxLines", Number.NaN],
  ["maxLines", "3"],
  ["maxLines", null],
  ["noteBy", 5],
  ["noteBy", "nobody has it"],
  ["textColor", "red"],
  ["textColor", 7],
])(
  "a box with an unusable %s, %j, is told once and the default is used",
  async (name, value) => {
    const fine = await shown(styleOf({}));
    const expected = fine.size();
    fine.leave();
    const { told, size, change } = await shown(styleOf({ [name]: value }));
    expect(told()).toEqual([unusable(`box.${name}`, value)]);
    expect(size()).toEqual(expected);
    // The same fault in a style that is made anew
    await change({ graphStyle: styleOf({ [name]: value }) });
    await loaded();
    expect(told()).toHaveLength(1);
  },
);

test.each<[unknown]>([[true], ["yes"], [5], [[]]])(
  "a box that is %j is told once and the node is a dot",
  async (box) => {
    const { told, size } = await shown(styleOf(box));
    expect(told()).toEqual([unusable("box", box)]);
    expect(size()).toEqual({ width: 2 * SIZE, height: 2 * SIZE });
  },
);

test.each([40, 400])(
  "a maxWidth of %i is used, and nothing is told",
  async (maxWidth) => {
    // A name that is wider than the usual widest box, on one line where it may
    const long = [{ ...nodes[0], label: "Carcinoma ".repeat(8) }, nodes[1]];
    const { told, size } = await shown(styleOf({ maxWidth }), { nodes: long });
    expect(size().width).toBeLessThanOrEqual(maxWidth);
    // Narrower than the usual one, or wider than it
    expect(size().width > 180).toBe(maxWidth > 180);
    expect(told()).toEqual([]);
  },
);

test.each<[string, object]>([
  ["the style of all nodes", { graphStyle: { node: { box: {} } } }],
  [
    "a rule",
    {
      graphStyle: {
        nodeRules: [{ by: "code", values: { C9335: { box: {} } } }],
      },
    },
  ],
  [
    "a state",
    {
      graphStyle: { states: { node: { selected: { box: {} } } } },
      selected: ["box"],
    },
  ],
  ["the application's function", { nodeStyle: () => ({ box: {} }) }],
])("in %s a box does nothing and nothing is told", async (_, given) => {
  const props = given as Partial<GraphViewProps>;
  const { told, size } = await shown(props.graphStyle ?? {}, props);
  // The radius that is so by default
  expect(size()).toEqual({ width: 20, height: 20 });
  expect(told()).toEqual([]);
});

/** A graph in a view of 800 by 600 whose size the test changes, with the time a size takes to come to rest */
async function resized(graphStyle: object) {
  const view = { width: 800, height: 600 };
  const its = measuring();
  const drawn = await drawnGraph(
    { nodes, edges: [], layout: its.layout, graphStyle },
    { view },
  );
  await loaded();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const to = (width: number, height: number) =>
    drawn.after(() => {
      drawn.resize(width, height);
      vi.advanceTimersByTime(1000);
      drawn.frame();
      drawn.frame();
    });
  // The first size at rest
  to(800, 600);
  its.rooms.length = 0;
  const change = async (more: Partial<GraphViewProps>) => {
    await drawn.change(more);
    await loaded();
  };
  return { ...drawn, ...its, to, change };
}

test("with a box the application's layout is asked again when the view has another width, and not for another height", async () => {
  const { to, rooms, room } = await resized(styleOf({}));
  to(800, 300);
  expect(rooms).toHaveLength(0);
  to(500, 300);
  expect(rooms).toHaveLength(1);
  expect(room().view.width).toBeLessThanOrEqual(500);
});

// A guard
test("without a box the application's layout is not asked again for another width", async () => {
  const { to, rooms } = await resized(styleOf(undefined));
  to(500, 600);
  expect(rooms).toHaveLength(0);
});

const renamed = [{ ...nodes[0], label: "Cyst" }, nodes[1]];
const renoted = [{ ...nodes[0], code: "C9335 and C2853, both" }, nodes[1]];

test.each<[string, Partial<GraphViewProps>]>([
  ["name", { nodes: renamed }],
  ["note", { nodes: renoted }],
  ["maxWidth", { graphStyle: styleOf({ noteBy: "code", maxWidth: 100 }) }],
])(
  "the application's layout is asked again when the %s of a box gives it another size, and not for another colour",
  async (_, changed) => {
    const { change, rooms } = await resized(styleOf({ noteBy: "code" }));
    await change({
      graphStyle: styleOf({ noteBy: "code" }, { color: "#ff0000" }),
    });
    expect(rooms).toHaveLength(0);
    await change(changed);
    expect(rooms).toHaveLength(1);
  },
);

const warnings = () =>
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
const OURS = [expect.arrayContaining([expect.stringContaining("SvelteKG")])];
const four = ["a", "b", "c", "d"].map((id) => ({
  ...{ id, label: NAME, type: "term" },
}));

test("places so close that more than half of the boxes overlap are warned of once", async () => {
  const warned = warnings();
  // All within a few units, as of a layout whose units are no pixels
  const { change } = await shown(styleOf({}), { nodes: four }, (i) => i);
  await change({ nodes: [...four, { id: "e", label: NAME, type: "term" }] });
  await loaded();
  expect(warned.mock.calls).toEqual(OURS);
});

test("half of the boxes on one place, and no more, are not warned of", async () => {
  const warned = warnings();
  const places = [0, 0, 1000, 2000];
  const { size } = await shown(styleOf({}), { nodes: four }, (i) => places[i]);
  expect(size("a").width).toBeGreaterThan(100);
  expect(warned).not.toHaveBeenCalled();
});

test("a textColor under 4.5:1 on the fill of its box is warned of once", async () => {
  const warned = warnings();
  const pale = styleOf({ textColor: "#888888" }, { color: "#999999" });
  const { change } = await shown(pale, { nodes: four });
  await change({ nodes: four.slice(1) });
  await loaded();
  expect(warned.mock.calls).toEqual(OURS);
});

test("a textColor that stands out enough is not warned of", async () => {
  const warned = warnings();
  const clear = styleOf({ textColor: "#000000" }, { color: "#ffffff" });
  const { size } = await shown(clear);
  expect(size().width).toBeGreaterThan(100);
  expect(warned).not.toHaveBeenCalled();
});

test("other letters have a graph with boxes measured anew, also under a built-in layout", async () => {
  const { events, restyled } = await shown(styleOf({}), { layout: "grid" });
  const before = restyled();
  events().onLetters!();
  flushSync();
  expect(restyled()).toBeGreaterThan(before);
});

const SIZES: [string, object][] = [
  ["a first box comes into it", styleOf({})],
  ["its box gets wider", styleOf({ maxWidth: 400 })],
];

test.each(SIZES)(
  "under a built-in layout the drawing is told that its nodes are where they belong when %s",
  async (name, after) => {
    const before = name.startsWith("a first") ? styleOf(undefined) : boxedAt40;
    const { change, since } = await shown(before, { layout: "grid" });
    since();
    await change({ graphStyle: after });
    await loaded();
    // By which a view that nobody has moved shows the graph whole again (sent.ts)
    expect(since()).toContain("place arrived");
  },
);

test.each(["grid", undefined])(
  "the last box leaves a graph that is shown, under %s",
  async (layout) => {
    const its = measuring();
    const given = { layout: layout ?? its.layout } as Partial<GraphViewProps>;
    const { change, since, styled } = await shown(styleOf({}), given);
    expect(styled()).toBeDefined();
    since();
    await change({ graphStyle: styleOf(undefined) });
    await loaded();
    const asked = since();
    expect(asked.join()).toMatch(/place arrived|show /);
    if (!layout) expect(its.room().sizeOf("box").width).toBe(2 * SIZE);
  },
);

test("another width while an earlier answer is awaited is asked for, and the last answer counts", async () => {
  const answers: (() => void)[] = [];
  const widths: number[] = [];
  const layout: LayoutFunction = (data, _options, room) => {
    widths.push(room.view.width);
    const x = room.view.width;
    return new Promise((done) =>
      answers.push(() =>
        done(new Map(data.nodes.map(({ id }) => [id, { x, y: 0 }]))),
      ),
    );
  };
  const view = { width: 800, height: 600 };
  const drawn = await drawnGraph(
    { nodes, edges: [], layout, graphStyle: styleOf({}) },
    { view },
  );
  await loaded();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const to = (width: number) =>
    drawn.after(() => {
      drawn.resize(width, 600);
      vi.advanceTimersByTime(1000);
      drawn.frame();
      drawn.frame();
    });
  to(800);
  to(500);
  expect(widths).toEqual([740, 440]);
  vi.useRealTimers();
  answers[1]();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
  answers[0]();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
  expect(drawn.spot("box")).toEqual({ x: 440, y: 0 });
});
