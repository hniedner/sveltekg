// A layout of the application's own: when its function is asked, and what becomes of its answer. Each step here is what
// the component does at each change: update() with what there is to show, then settle(). How the nodes glide and what
// the user sees while an answer is awaited is site/browser/own-layout.spec.ts.
import { expect, test, vi } from "vitest";
import { usableData, type GraphData } from "../data.ts";
import type { GraphLayout, LayoutFunction, LayoutOptions } from "../types.ts";
import { layOut } from "./layout.ts";
import type { Place, Places } from "./place.ts";
import { placeNew } from "./place-new.ts";
import { Positions, type Arrangement } from "./positions.ts";
import { distance, graph, spot } from "../../../test/graphs.ts";

const ids = "a b c d";
const edges = "b>a c>a d>c";
const data = graph(ids, edges);
// c is expanded by two children
const more = graph(`${ids} e f`, `${edges} e>c f>c`);
const most = graph(`${ids} e f g`, `${edges} e>c f>c g>c`);
const other = graph("x y z", "x>y");
const again = () => graph(ids, edges);

// An arrangement with another shape and another middle for each number of nodes, and for each `bend`
const bent =
  (bend: number) =>
  ({ nodes }: GraphData): Map<string, Place> =>
    new Map(
      nodes.map(({ id }, at) => [
        id,
        {
          x: (1000 + 10 * at) * nodes.length,
          y: bend * at ** 2 - nodes.length,
        },
      ]),
    );
const curve = bent(7);
const steep = bent(70);

// The component as far as it moves nodes. It starts with nothing on the page
function component() {
  const answered = vi.fn();
  const positions = new Positions(answered);
  const show = (
    of: GraphData,
    layout: GraphLayout | LayoutFunction,
    options: LayoutOptions = {},
  ): Arrangement => {
    let arrangement: Arrangement | undefined;
    // Nothing the application's function does is an error of the component
    expect(() => {
      arrangement = positions.update(of, layout, options);
      positions.settle(false);
    }).not.toThrow();
    return arrangement!;
  };
  // All movement to its end
  const arrive = () => {
    while (positions.run) {
      positions.run.step();
      positions.follow();
    }
    positions.glide(1);
  };
  return { positions, answered, show, arrive };
}

// A function whose answers the test gives, by the number of the call from 0
function asking() {
  const calls: {
    data: GraphData;
    answer: (places: unknown) => Promise<void>;
    fail: (error: Error) => Promise<void>;
  }[] = [];
  // What waits for the answer has run
  const heard = () => new Promise<void>((done) => setTimeout(done));
  const layout: LayoutFunction = (data) =>
    new Promise((resolve, reject) => {
      calls.push({
        data,
        answer: (places) => {
          resolve(places as Places);
          return heard();
        },
        fail: (error) => {
          reject(error);
          return heard();
        },
      });
    });
  return { calls, layout };
}

const copy = (places: Places) => new Map(places);

// Each node's place from the first one's
function shape(places: Places) {
  const [first] = places.values();
  return Object.fromEntries(
    [...places].map(([id, { x, y }]) => [
      id,
      { x: Math.round(x - first.x), y: Math.round(y - first.y) },
    ]),
  );
}

test("the function is given the usable data with the application's own objects and its options, and its places are there at once", () => {
  const nodes = [
    { id: "a", label: "First", weight: 3 },
    { id: "a", label: "Second", weight: 4 },
    { id: "b", label: "Organ", weight: 5 },
  ];
  const links = [
    { source: "a", target: "missing", since: 1 },
    { source: "a", target: "b", since: 2 },
  ];
  const options = { center: ["b"] };
  const places = new Map([
    ["a", { x: 3, y: -4 }],
    ["b", { x: 50, y: 60 }],
  ]);
  const layout = vi.fn((): Places => places);
  const { positions, answered, show } = component();
  expect(show(usableData(nodes, links), layout, options)).toEqual({
    positions: places,
    fit: true,
  });
  expect(layout.mock.calls).toEqual([
    [
      { nodes: [nodes[0], nodes[2]], edges: [links[1]] },
      options,
      expect.anything(),
    ],
  ]);
  const [given] = layout.mock.calls[0] as unknown as [GraphData];
  expect(given.nodes[0]).toBe(nodes[0]);
  expect(given.edges[0]).toBe(links[1]);
  expect(positions.awaited).toBeUndefined();
  expect(answered).not.toHaveBeenCalled();
  expect(positions.issues).toEqual([]);
});

test.each<[string, LayoutOptions]>([
  ["direction", { center: ["a"], direction: "LR" }],
  ["hierarchyTypes", { center: ["a"], hierarchyTypes: ["is_a"] }],
  ["center", { center: ["b"] }],
])("another %s has the function lay out again", (_, options) => {
  const layout = vi.fn(curve);
  const { show } = component();
  show(data, layout, { center: ["a"] });
  layout.mockImplementation(steep);
  expect(show(data, layout, options)).toEqual({
    positions: steep(data),
    fit: true,
  });
  expect(layout).toHaveBeenCalledTimes(2);
  expect(layout).toHaveBeenLastCalledWith(data, options, expect.anything());
});

test("another function is another layout, as is one of the names, and the function after it", () => {
  const { positions, show } = component();
  show(data, curve);
  expect(show(data, steep)).toEqual({ positions: steep(data), fit: true });
  expect(positions.active).toBeUndefined();
  expect(show(data, "grid")).toEqual({
    positions: layOut(data, "grid", {}),
    fit: true,
  });
  expect(positions.active).toBe("grid");
  expect(show(data, steep)).toEqual({ positions: steep(data), fit: true });
  expect(positions.active).toBeUndefined();
});

test("once forgotten, the graph is given to the function again and shown whole", () => {
  const layout = vi.fn(curve);
  const { positions, show } = component();
  show(data, layout);
  layout.mockImplementation(steep);
  positions.forget();
  expect(show(data, layout)).toEqual({ positions: steep(data), fit: true });
});

test("another graph is given to the function and shown whole", () => {
  const { show } = component();
  show(data, curve);
  expect(show(other, curve)).toEqual({ positions: curve(other), fit: true });
  // One node in common is no arrangement to keep
  const step = graph("x k l", "k>x l>x");
  expect(show(step, curve)).toEqual({ positions: curve(step), fit: true });
});

const options: LayoutOptions = { direction: "LR", center: ["a"] };
test.each<[string, GraphData, LayoutOptions]>([
  ["the same data and options", data, options],
  ["equal options in another object", data, { ...options, center: ["a"] }],
  [
    "equal options in another order",
    data,
    { center: ["a"], direction: "LR", hierarchyTypes: undefined },
  ],
  ["the same graph in new objects", again(), options],
])("the function is not called again for %s", (_, of, given) => {
  const layout = vi.fn(curve);
  const { show } = component();
  const { positions } = show(data, layout, options);
  const next = show(of, layout, given);
  expect(next).toEqual({ positions: curve(data), fit: false });
  // The same map, or the graph would be drawn anew
  expect(next.positions).toBe(positions);
  expect(layout).toHaveBeenCalledOnce();
});

const changes: [string, GraphData, GraphData][] = [
  ["grows", data, more],
  ["shrinks", more, data],
];

test.each(changes)(
  "a graph that %s is given to the function again, and glides to its answer, which is moved so that the changed node stays",
  (_, was, is) => {
    const layout = vi.fn(curve);
    const { show, arrive } = component();
    const before = copy(show(was, layout).positions);
    const { positions, fit } = show(is, layout);
    expect(layout.mock.calls.map(([of]) => of)).toEqual([was, is]);
    expect(fit).toBe(false);
    // The glide starts where the nodes were
    for (const id of ["a", "b", "c", "d"])
      expect(positions.get(id)).toEqual(before.get(id));
    arrive();
    expect(positions.get("c")).toEqual(before.get("c"));
    expect(shape(positions)).toEqual(shape(curve(is)));
  },
);

test.each(changes)(
  "while the answer for a graph that %s is awaited the picture stays, with new nodes near their neighbours; then it glides to the answer as a whole",
  async (_, was, is) => {
    const { calls, layout } = asking();
    const { positions, answered, show, arrive } = component();
    show(was, layout);
    await calls[0].answer(curve(was));
    const before = copy(show(was, layout).positions);
    answered.mockClear();

    const waiting = show(is, layout);
    expect(positions.awaited).toBe("change");
    expect(waiting.fit).toBe(false);
    expect([...waiting.positions.keys()]).toEqual(is.nodes.map(({ id }) => id));
    const at = spot(waiting.positions);
    for (const { id } of is.nodes)
      if (before.has(id)) expect(at(id)).toEqual(before.get(id));
      else
        expect(distance(at(id), at("c"))).toBeLessThan(
          distance(at("a"), at("c")),
        );
    const held = copy(waiting.positions);

    await calls[1].answer(curve(is));
    expect(answered).toHaveBeenCalled();
    const next = show(is, layout);
    expect(positions.awaited).toBeUndefined();
    expect(next.fit).toBe(false);
    expect(copy(next.positions)).toEqual(held);
    arrive();
    expect(next.positions.get("c")).toEqual(before.get("c"));
    expect(shape(next.positions)).toEqual(shape(curve(is)));
    expect(calls).toHaveLength(2);
  },
);

const dropped = { x: 5000, y: -500 };

test("a dragged node stays while the graph grows, until it is laid out anew", () => {
  const { positions, show, arrive } = component();
  show(data, curve);
  positions.move("b", dropped);
  const grown = show(more, curve).positions;
  arrive();
  expect(grown.get("b")).toEqual(dropped);
  // The others went where the answer has them
  const { b } = shape(grown);
  expect(shape(grown)).toEqual({ ...shape(curve(more)), b });
  expect(show(more, steep).positions).toEqual(steep(more));
  positions.move("b", dropped);
  positions.forget();
  expect(show(more, steep).positions).toEqual(steep(more));
});

test("nodes that are dragged before and while an answer is awaited stay where they were dropped", async () => {
  const { calls, layout } = asking();
  const { positions, show, arrive } = component();
  show(data, layout);
  await calls[0].answer(curve(data));
  show(data, layout);
  const early = { x: 3000, y: 900 };
  positions.move("d", early);
  show(more, layout);
  expect(positions.move("b", dropped)).toBe(true);
  expect(show(more, layout).positions.get("b")).toEqual(dropped);
  await calls[1].answer(curve(more));
  const { positions: places } = show(more, layout);
  for (const end of [() => {}, arrive]) {
    end();
    expect(places.get("b")).toEqual(dropped);
    expect(places.get("d")).toEqual(early);
  }
  const { b, d } = shape(places);
  expect(shape(places)).toEqual({ ...shape(curve(more)), b, d });
});

test("the first answer is awaited, asked for once however often the graph is shown meanwhile, and then shown whole once", async () => {
  const { calls, layout } = asking();
  const { positions, answered, show } = component();
  for (const of of [data, data, again()]) {
    const { positions: places } = show(of, layout);
    expect(positions.awaited).toBe("anew");
    // The drawing is made with them, though nobody sees it
    for (const { id } of data.nodes)
      expect(places.get(id)).toEqual({
        x: expect.any(Number) as number,
        y: expect.any(Number) as number,
      });
  }
  expect(calls).toHaveLength(1);
  expect(answered).not.toHaveBeenCalled();
  await calls[0].answer(curve(data));
  expect(answered).toHaveBeenCalled();
  const { positions: places, fit } = show(again(), layout);
  expect({ places, fit }).toEqual({ places: curve(data), fit: true });
  expect(positions.awaited).toBeUndefined();
  expect(positions.active).toBeUndefined();
  const next = show(data, layout);
  expect(next.fit).toBe(false);
  expect(next.positions).toBe(places);
  expect(calls).toHaveLength(1);
});

test.each<[string, GraphData, LayoutOptions, boolean]>([
  ["other options", data, { direction: "LR" }, false],
  ["another graph", other, {}, false],
  ["a relayout", data, {}, true],
])(
  "%s after the first answer is awaited as the first is, and shown whole",
  async (_, of, given, forget) => {
    const { calls, layout } = asking();
    const { positions, show } = component();
    show(data, layout);
    await calls[0].answer(curve(data));
    show(data, layout);
    if (forget) positions.forget();
    show(of, layout, given);
    expect(positions.awaited).toBe("anew");
    await calls[1].answer(steep(of));
    expect(show(of, layout, given)).toEqual({
      positions: steep(of),
      fit: true,
    });
  },
);

type Answering = ReturnType<typeof asking>["calls"][number];
const early: [string, (call: Answering) => Promise<void>][] = [
  ["answer", (call) => call.answer(steep(call.data))],
  ["answer that is no map", (call) => call.answer([])],
  ["failure", (call) => call.fail(new Error("too late"))],
];
// What the application asks for while the first answer is awaited
const later: [string, GraphData, LayoutOptions, boolean][] = [
  ["a graph that has grown", more, {}, false],
  ["another graph", other, {}, false],
  ["other options", data, { direction: "LR" }, false],
  ["a relayout", data, {}, true],
];
const races = later.flatMap(([what, ...now]) =>
  early.flatMap(([kind, come]) =>
    (["before", "after"] as const).map(
      (when) => [kind, when, what, come, now] as const,
    ),
  ),
);

test.each(races)(
  "an earlier %s that comes %s that for %s is ignored",
  async (_, when, _what, come, [of, given, forget]) => {
    const { calls, layout } = asking();
    const { positions, show } = component();
    show(data, layout);
    if (forget) positions.forget();
    show(of, layout, given);
    expect(calls).toHaveLength(2);
    if (when === "before") {
      await come(calls[0]);
      show(of, layout, given);
      expect(positions.awaited).toBe("anew");
    }
    await calls[1].answer(curve(of));
    expect(show(of, layout, given)).toEqual({
      positions: curve(of),
      fit: true,
    });
    if (when === "after") {
      await come(calls[0]);
      expect(show(of, layout, given)).toEqual({
        positions: curve(of),
        fit: false,
      });
    }
    expect(positions.awaited).toBeUndefined();
    expect(positions.active).toBeUndefined();
    expect(positions.issues).toEqual([]);
    expect(calls).toHaveLength(2);
  },
);

test.each(early)(
  "the late %s of a function that has given way to a name is ignored",
  async (_, come) => {
    const { calls, layout } = asking();
    const { positions, show } = component();
    show(data, layout);
    const grid = { positions: layOut(data, "grid", {}), fit: true };
    expect(show(data, "grid")).toEqual(grid);
    expect(positions.awaited).toBeUndefined();
    await come(calls[0]);
    expect(show(data, "grid")).toEqual({ ...grid, fit: false });
    expect(positions.active).toBe("grid");
    expect(positions.issues).toEqual([]);
  },
);

test("of two answers awaited for a graph that grows twice only the latest moves the nodes", async () => {
  const { calls, layout } = asking();
  const { positions, show, arrive } = component();
  show(data, layout);
  await calls[0].answer(curve(data));
  const before = copy(show(data, layout).positions);
  show(more, layout);
  show(most, layout);
  await calls[1].answer(steep(more));
  const waiting = copy(show(most, layout).positions);
  expect(positions.awaited).toBe("change");
  for (const [id, place] of before) expect(waiting.get(id)).toEqual(place);
  await calls[2].answer(curve(most));
  const { positions: places, fit } = show(most, layout);
  arrive();
  expect(fit).toBe(false);
  expect(places.get("c")).toEqual(before.get("c"));
  expect(shape(places)).toEqual(shape(curve(most)));
});

const unplaced: [string, unknown][] = [
  ["not a number", { x: Number.NaN, y: 0 }],
  ["infinite", { x: 0, y: Number.POSITIVE_INFINITY }],
  ["too far out to be told from others", { x: 0, y: -1e10 }],
  ["half a place", { x: 0 }],
  ["text", { x: "1", y: "2" }],
  ["null", null],
  ["no object", 5],
];
test.each([["missing", undefined] as const, ...unplaced])(
  "a node whose place is %s goes near its neighbours, and is told with the application's own node",
  (_, place) => {
    const good = new Map([...curve(data)].filter(([id]) => id !== "d"));
    const answer = new Map<string, unknown>(good);
    if (place !== undefined) answer.set("d", place);
    const { positions, show } = component();
    expect(show(data, () => answer as Places)).toEqual({
      positions: placeNew(data, good),
      fit: true,
    });
    expect(positions.issues).toEqual([
      { kind: "unplaced-node", node: data.nodes[3] },
    ]);
    const [issue] = positions.issues;
    expect("node" in issue && issue.node).toBe(data.nodes[3]);
    expect(positions.active).toBeUndefined();
  },
);

test("an answer without any place still has each node stand on a place of its own", () => {
  const { positions, show } = component();
  const { positions: places } = show(data, () => new Map());
  const spots = [...places.values()].filter(
    ({ x, y }) => Number.isFinite(x) && Number.isFinite(y),
  );
  expect(new Set(spots.map(({ x, y }) => `${x} ${y}`)).size).toBe(4);
  expect(positions.issues).toEqual(
    data.nodes.map((node) => ({ kind: "unplaced-node", node })),
  );
});

test("a map of another frame or library places the nodes as one of this page does", () => {
  const places = curve(data);
  const foreign = {
    get: (id: string) => places.get(id),
  } as unknown as Places;
  expect(component().show(data, () => foreign).positions).toEqual(
    component().show(data, curve).positions,
  );
});

test("a getter in the answer is read once", () => {
  let reads = 0;
  const place = {
    get x() {
      return (reads += 1) === 1 ? 5 : Number.NaN;
    },
    y: 0,
  };
  const { show } = component();
  const { positions: places } = show(graph("a"), () => new Map([["a", place]]));
  expect(places.get("a")).toEqual({ x: 5, y: 0 });
});

test("the answer for a whole ontology costs no more than the part that is shown, nor does it set its spacing", () => {
  const answer = new Map([...curve(data)].filter(([id]) => id !== "d"));
  const alone = component().show(data, () => new Map(answer)).positions;
  for (let i = 0; i < 1000; i += 1) answer.set(`other ${i}`, { x: i, y: 1e6 });
  expect(component().show(data, () => answer).positions).toEqual(alone);
});

test("ids in the answer that the graph does not have are ignored", () => {
  const { positions, show } = component();
  const answer = curve(data).set("stranger", { x: 9e6, y: 9e6 });
  expect(show(data, () => answer)).toEqual({
    positions: curve(data),
    fit: true,
  });
  expect(positions.issues).toEqual([]);
});

test("what was unusable in an answer is not said of the next data while theirs is awaited, nor after a good one", async () => {
  const { calls, layout } = asking();
  const { positions, show } = component();
  show(data, layout);
  await calls[0].answer(new Map([...curve(data)].slice(1)));
  show(data, layout);
  expect(positions.issues).toEqual([
    { kind: "unplaced-node", node: data.nodes[0] },
  ]);
  show(more, layout);
  expect(positions.issues).toEqual([]);
  await calls[1].answer(curve(more));
  show(more, layout);
  expect(positions.issues).toEqual([]);
});

const broken = new Error("no arrangement");
// Tells the application what was expected of its function
const noMap = expect.objectContaining({
  message: expect.stringContaining("Map") as string,
}) as unknown;
const failures: [string, LayoutFunction, unknown][] = [
  ["answers a list", () => [] as unknown as Places, noMap],
  ["answers an object", () => ({}) as Places, noMap],
  ["answers nothing", () => undefined as unknown as Places, noMap],
  ["promises no map", () => Promise.resolve(null as unknown as Places), noMap],
  [
    "throws",
    () => {
      throw broken;
    },
    broken,
  ],
  ["rejects", () => Promise.reject(broken), broken],
];

test.each(failures)(
  "a function that %s is told once as a failed layout, and the graph is laid out by force",
  async (_, does, error) => {
    const layout = vi.fn(does);
    const { positions, show, arrive } = component();
    show(data, layout);
    // A promise has been heard by then
    await new Promise((done) => setTimeout(done));
    const { positions: places } = show(data, layout);
    expect(positions.awaited).toBeUndefined();
    expect(positions.active).toBe("force");
    expect(positions.issues).toEqual([{ kind: "failed-layout", error }]);
    arrive();
    expect(places).toEqual(layOut(data, "force", {}));
    expect(show(again(), layout).positions).toBe(places);
    expect(layout).toHaveBeenCalledOnce();
  },
);

test("a function that fails for a graph that has grown has it laid out anew by force, and is asked again for the next", () => {
  const layout = vi.fn(curve);
  const { positions, show, arrive } = component();
  show(data, layout);
  positions.move("b", dropped);
  layout.mockImplementationOnce(() => {
    throw broken;
  });
  const { positions: places, fit } = show(more, layout);
  arrive();
  expect(fit).toBe(true);
  expect(places).toEqual(layOut(more, "force", {}));
  expect(positions.active).toBe("force");
  show(most, layout);
  expect(layout).toHaveBeenCalledTimes(3);
  expect(positions.active).toBeUndefined();
  expect(positions.issues).toEqual([]);
});

test("the application's map and the drawing's places do not change each other", () => {
  const answer = curve(data);
  const { positions, show } = component();
  const { positions: places } = show(data, () => answer);
  positions.move("a", dropped);
  expect(answer).toEqual(curve(data));
  Object.assign(answer.get("b")!, { x: 1, y: 1 });
  answer.delete("c");
  answer.set("d", { x: 2, y: 2 });
  expect(places).toEqual(curve(data).set("a", dropped));
});

test("a graph that grows and then loses all its first nodes while an answer is awaited goes to the answer around the others", async () => {
  const { calls, layout } = asking();
  const { show, arrive } = component();
  show(graph("a b", "b>a"), layout);
  await calls[0].answer(curve(calls[0].data));
  show(graph("a b", "b>a"), layout);
  show(graph("a b c d e", "b>a c>b d>c e>c"), layout);
  const left = graph("c d e", "d>c e>c");
  show(left, layout);
  await calls[2].answer(curve(left));
  const { positions: places } = show(left, layout);
  arrive();
  expect(shape(places)).toEqual(shape(curve(left)));
});
