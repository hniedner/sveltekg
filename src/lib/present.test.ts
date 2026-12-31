import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import type { SeenForce } from "./layout/force-seen.ts";
import { present } from "./present.ts";
import { resolveStyles } from "./style.ts";

const data = { nodes: [{ id: "a", label: "a" }], edges: [] };
const more = { nodes: [...data.nodes, { id: "b", label: "b" }], edges: [] };
const numbered = { nodes: [{ id: 0 as never, label: "a" }], edges: [] };
const positions = new Map([["a", { x: 0, y: 0 }]]);
const moved = new Map([["a", { x: 1, y: 0 }]]);
const shown = { data, positions };
const no = { anew: false, whole: false, zoom: 0, still: false };
const stay = { positions, fit: false };

test.each([
  ["the first data is shown", undefined, data, stay, no, ["show"]],
  ["other data are shown", shown, more, stay, no, ["show"]],
  [
    "other places are shown",
    shown,
    data,
    { positions: moved, fit: false },
    no,
    ["show"],
  ],
  [
    "without motion the view goes with places that are there at once",
    shown,
    data,
    { positions: moved, fit: false },
    { ...no, still: true },
    ["show", "arrived still"],
  ],
  [
    "also in a drawing that is a new one for places that are known",
    undefined,
    data,
    stay,
    { ...no, still: true },
    ["show", "arrived still"],
  ],
  ["else only the styles change", shown, data, stay, no, ["restyle"]],
  [
    "a graph laid out anew is shown whole",
    shown,
    data,
    { positions: moved, fit: true },
    no,
    ["show", "fit"],
  ],
  [
    "asked for, the graph is shown whole where it stands",
    shown,
    data,
    stay,
    { ...no, whole: true },
    ["restyle", "fit"],
  ],
  [
    "asked for, the places are forgotten first",
    shown,
    data,
    { positions: moved, fit: true },
    { ...no, anew: true },
    ["forget", "show", "fit"],
  ],
  [
    "the view glides to a node",
    shown,
    more,
    stay,
    { ...no, to: "b" },
    ["show", "glide to b"],
  ],
  [
    "or jumps",
    shown,
    more,
    stay,
    { ...no, to: "b", still: true },
    ["show", "jump to b"],
  ],
  [
    "asked for, the view zooms by the steps, in a glide",
    shown,
    data,
    stay,
    { ...no, zoom: 2 },
    ["restyle", "zoom 2"],
  ],
  [
    "or zooms out and jumps",
    shown,
    data,
    stay,
    { ...no, zoom: -1, still: true },
    ["restyle", "zoom -1 still"],
  ],
  [
    "a zoom asked for with the graph whole counts from the whole",
    shown,
    data,
    stay,
    { ...no, whole: true, zoom: 1 },
    ["restyle", "fit", "zoom 1"],
  ],
  [
    "the view goes to a node whose id is a number, as in unchecked data",
    shown,
    numbered,
    stay,
    { ...no, to: 0 as never },
    ["show", "glide to 0"],
  ],
  [
    "an unknown node moves nothing",
    shown,
    data,
    stay,
    { ...no, to: "b" },
    ["restyle"],
  ],
])("%s", (_, before, now, arrangement, wish, expected) => {
  const calls: string[] = [];
  const call = (name: string) => () => void calls.push(name);
  const drawing = {
    stay: call("stay"),
    show: call("show"),
    restyle: call("restyle"),
    fit: call("fit"),
    place: (_: unknown, arrived: boolean, still: boolean) =>
      void calls.push(
        `${arrived ? "arrived" : "on the way"}${still ? " still" : ""}`,
      ),
    fitTo: (ids: readonly string[], still: boolean) =>
      void calls.push(`fit ${ids.join(" ")}${still ? " still" : ""}`),
    jumpTo: (id: string) => void calls.push(`jump to ${id}`),
    glideTo: (id: string) => void calls.push(`glide to ${id}`),
    zoom: (steps: number, still: boolean) =>
      void calls.push(`zoom ${steps}${still ? " still" : ""}`),
  };
  const places = {
    forget: call("forget"),
    update: () => arrangement,
    settle: () => false,
    runOf: () => ({}),
  };
  const view = {
    data: now,
    visible: now,
    layout: "grid" as const,
    layoutOptions: {},
    styles: resolveStyles(now, {}),
  };
  expect(present(drawing, places, before, view, wish)).toEqual({
    data: now,
    positions: arrangement.positions,
  });
  expect(calls).toEqual(expected);
});

test.each([true, false])(
  "for a graph that has grown the view stays before the nodes are drawn, and only then goes to a node (still: %s)",
  (still) => {
    const calls: unknown[] = [];
    const call =
      (name: string) =>
      (...of: unknown[]) =>
        void calls.push([name, ...(name === "settle" ? of : [])]);
    const drawing = {
      stay: call("stay"),
      show: call("show"),
      restyle: call("restyle"),
      fit: call("fit"),
      place: call("place"),
      fitTo: call("go"),
      jumpTo: call("go"),
      glideTo: call("go"),
      zoom: call("zoom"),
    };
    const places = {
      forget: call("forget"),
      update: () => stay,
      runOf: () => ({}),
      settle(at: boolean) {
        call("settle")(at);
        return true;
      },
    };
    const view = {
      data: more,
      visible: more,
      layout: "grid" as const,
      layoutOptions: {},
      styles: resolveStyles(more, {}),
    };
    present(drawing, places, shown, view, { ...no, to: "b", still });
    expect(calls).toEqual([["settle", still], ["stay"], ["show"], ["go"]]);
  },
);

// What the drawing is told of the movement with a graph that is new to it
function heardOf(of: GraphData, places: object, fit = false): unknown[] {
  const heard: unknown[] = [];
  const nothing = () => undefined;
  const drawing = {
    stay: nothing,
    show: (...[, , , movement]: unknown[]) => void heard.push(movement),
    restyle: nothing,
    fit: nothing,
    fitTo: nothing,
    place: nothing,
    jumpTo: nothing,
    glideTo: nothing,
    zoom: nothing,
  };
  const view = {
    data: of,
    visible: of,
    layout: "grid" as const,
    layoutOptions: {},
    styles: resolveStyles(of, {}),
  };
  const all = {
    forget: nothing,
    update: () => ({ positions, fit }),
    settle: () => false,
    runOf: () => ({}),
    ...places,
  };
  present(drawing, all, undefined, view, no);
  return heard;
}

test.each([
  ["stand", {}, { arrived: true, settling: false }],
  ["glide", { moving: {} }, { arrived: false, settling: false }],
  ["settle", { moving: {}, run: {} }, { arrived: false, settling: true }],
])(
  "the drawing hears with the graph whether its nodes %s",
  (_, movement, expected) => {
    const places = movement as { moving?: object; run?: SeenForce };
    expect(heardOf(data, places)).toMatchObject([expected]);
  },
);

test.each([
  ["laid out anew with nodes that may be taken apart", true, 40],
  ["changed, by a layout that says nothing of that", false, null],
  ["changed, by a layout that says only where they are", false, "places"],
] as const)(
  "the drawing hears with a graph that is %s whether it is anew, how far apart its nodes are and which names come first",
  (_, anew, apart) => {
    const says = typeof apart === "number" ? { apart } : {};
    const drawn = apart === null ? {} : { places: positions, ...says };
    expect(heardOf(more, { drawn }, anew)).toMatchObject([
      { anew, apart: says.apart ?? null, naming: { order: ["a", "b"] } },
    ]);
  },
);

const THREE = {
  nodes: ["a", "b", "c"].map((id) => ({ id, label: id })),
  edges: [],
};
const without = (id: string) => ({
  nodes: THREE.nodes.filter((node) => node.id !== id),
  edges: [],
});

test.each([
  ["some are fitted", ["b", "a"], THREE, false, ["fit a b"]],
  [
    "without a glide",
    ["a", "b"],
    THREE,
    true,
    ["arrived still", "fit a b still"],
  ],
  [
    "hidden and unknown ones are passed over, as they are by now",
    ["a", "b", "nobody"],
    without("b"),
    false,
    ["fit a"],
  ],
  ["all of them are the whole graph", ["a", "b", "c"], THREE, false, ["fit"]],
  [
    "all that are not hidden are not, whose places are part of the whole",
    ["a", "c"],
    without("b"),
    false,
    ["fit a c"],
  ],
  [
    "of none that is drawn nothing moves",
    ["b", "nobody"],
    without("b"),
    false,
    [],
  ],
  ["nor of none at all", [], THREE, false, []],
] as const)("asked for with nodes, %s", (_, to, visible, still, expected) => {
  const calls: string[] = [];
  const places = new Map(THREE.nodes.map(({ id }, x) => [id, { x, y: 0 }]));
  const drawing = {
    show: () => undefined,
    restyle: () => undefined,
    stay: () => undefined,
    fit: () => void calls.push("fit"),
    place: () => void calls.push("arrived still"),
    zoom: () => undefined,
    jumpTo: () => undefined,
    glideTo: () => undefined,
    fitTo: (ids: readonly string[], still: boolean) =>
      void calls.push(`fit ${ids.join(" ")}${still ? " still" : ""}`),
  };
  present(
    drawing,
    {
      forget: () => undefined,
      settle: () => false,
      runOf: () => ({}),
      update: () => ({ positions: places, fit: false }),
    },
    undefined,
    {
      ...{ data: THREE, visible, layout: "grid", layoutOptions: {} },
      styles: resolveStyles(visible, {}),
    },
    { ...no, to, still },
  );
  expect(calls).toEqual(expected);
});

test.each<[string, object, string[]]>([
  ["stand", {}, ["restyle", "arrived"]],
  ["are on their way", { moving: {} }, ["restyle"]],
])(
  "boxes of other sizes in nodes that %s: the view is told only where nothing moves",
  (_, movement, expected) => {
    const calls: string[] = [];
    const call = (name: string) => () => void calls.push(name);
    const drawing = {
      ...{ stay: call("stay"), show: call("show"), restyle: call("restyle") },
      ...{ fit: call("fit"), fitTo: call("fit some"), zoom: call("zoom") },
      ...{ jumpTo: call("jump"), glideTo: call("glide") },
      place: call("arrived"),
    };
    const places = {
      ...{ forget: call("forget"), update: () => stay, settle: () => false },
      ...{ runOf: () => ({}), ...movement },
    };
    const styles = {
      ...resolveStyles(data, {}),
      sized: { key: "other" },
    } as unknown as ReturnType<typeof resolveStyles>;
    const view = { data, visible: data, styles, layout: "grid" as const };
    const before = { ...shown, sizes: "one" };
    present(drawing, places, before, { ...view, layoutOptions: {} }, no);
    expect(calls).toEqual(expected);
  },
);
