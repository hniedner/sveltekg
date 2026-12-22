import { expect, test } from "vitest";
import { present } from "./present.ts";
import { resolveStyles } from "./style.ts";

const data = { nodes: [{ id: "a", label: "a" }], edges: [] };
const more = { nodes: [...data.nodes, { id: "b", label: "b" }], edges: [] };
const positions = new Map([["a", { x: 0, y: 0 }]]);
const moved = new Map([["a", { x: 1, y: 0 }]]);
const shown = { data, positions };

test.each([
  ["the first data is shown", undefined, data, positions, false, ["show"]],
  ["other data are shown", shown, more, positions, false, ["show"]],
  ["other places are shown", shown, data, moved, false, ["show"]],
  ["else only the styles change", shown, data, positions, false, ["restyle"]],
  [
    "a graph laid out anew is shown whole",
    shown,
    data,
    moved,
    true,
    ["show", "fit"],
  ],
])("%s", (_, before, now, places, fit, expected) => {
  const calls: string[] = [];
  const drawing = {
    show: () => void calls.push("show"),
    restyle: () => void calls.push("restyle"),
    fit: () => void calls.push("fit"),
  };
  const arrangement = { positions: places, fit };
  const styles = resolveStyles(now, {});
  expect(present(drawing, before, now, arrangement, styles)).toEqual({
    data: now,
    positions: places,
  });
  expect(calls).toEqual(expected);
});
