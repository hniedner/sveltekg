import { expect, test } from "vitest";
import { present } from "./present.ts";
import { resolveStyles } from "./style.ts";

const data = { nodes: [{ id: "a", label: "a" }], edges: [] };
const more = { nodes: [...data.nodes, { id: "b", label: "b" }], edges: [] };
const positions = new Map([["a", { x: 0, y: 0 }]]);
const moved = new Map([["a", { x: 1, y: 0 }]]);
const shown = { data, positions };
const no = { anew: false, whole: false, still: false };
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
    show: call("show"),
    restyle: call("restyle"),
    fit: call("fit"),
    jumpTo: (id: string) => void calls.push(`jump to ${id}`),
    glideTo: (id: string) => void calls.push(`glide to ${id}`),
    zoom: (steps: number, still: boolean) =>
      void calls.push(`zoom ${steps}${still ? " still" : ""}`),
  };
  const places = { forget: call("forget"), update: () => arrangement };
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
