import { expect, test } from "vitest";
import type { SeenForce } from "./layout/force-seen.ts";
import { after, NO_WISH, present } from "./present.ts";
import { resolveStyles } from "./style.ts";

const data = { nodes: [{ id: "a", label: "a" }], edges: [] };
const more = { nodes: [...data.nodes, { id: "b", label: "b" }], edges: [] };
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
    jumpTo: (id: string) => void calls.push(`jump to ${id}`),
    glideTo: (id: string) => void calls.push(`glide to ${id}`),
    zoom: (steps: number, still: boolean) =>
      void calls.push(`zoom ${steps}${still ? " still" : ""}`),
  };
  const places = {
    forget: call("forget"),
    update: () => arrangement,
    settle: () => false,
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
      jumpTo: call("go"),
      glideTo: call("go"),
      zoom: call("zoom"),
    };
    const places = {
      forget: call("forget"),
      update: () => stay,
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

test("what was asked for before the graph is shown whole comes after that, unless the whole was asked for since", () => {
  const before = { ...NO_WISH, to: "a", zoom: 1 };
  expect(after(before, NO_WISH)).toEqual(before);
  expect(after(before, { ...NO_WISH, to: "b", zoom: 1 })).toEqual({
    ...NO_WISH,
    to: "b",
    zoom: 2,
  });
  const whole = { ...NO_WISH, whole: true };
  expect(after(before, whole)).toEqual(whole);
  const anew = { ...NO_WISH, anew: true };
  expect(after(before, anew)).toEqual(anew);
});

test.each([
  ["stand", {}, { arrived: true, settling: false }],
  ["glide", { moving: {} }, { arrived: false, settling: false }],
  ["settle", { moving: {}, run: {} }, { arrived: false, settling: true }],
])(
  "the drawing hears with the graph whether its nodes %s",
  (_, movement, expected) => {
    const heard: unknown[] = [];
    const nothing = () => undefined;
    const drawing = {
      stay: nothing,
      show: (...[, , , movement]: unknown[]) => void heard.push(movement),
      restyle: nothing,
      fit: nothing,
      place: nothing,
      jumpTo: nothing,
      glideTo: nothing,
      zoom: nothing,
    };
    const places = {
      forget: nothing,
      update: () => stay,
      settle: () => false,
      ...(movement as { moving?: object; run?: SeenForce }),
    };
    const view = {
      data,
      visible: data,
      layout: "grid" as const,
      layoutOptions: {},
      styles: resolveStyles(data, {}),
    };
    present(drawing, places, undefined, view, no);
    expect(heard).toMatchObject([expected]);
  },
);
