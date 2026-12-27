// The legend's samples have the colour of the ground they stand on, which is the drawing's.
import { render } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { CLEAR, DARK, grounded, hex, LIGHT } from "../../test/pair-stage.ts";
import { styleWith } from "../../test/rules-stage.ts";
import { GraphLegend } from "./index.ts";

afterEach(() => void vi.restoreAllMocks());

const graphStyle = styleWith({
  node: { borderColor: { light: "#111111", dark: "#eeeeee" }, borderWidth: 2 },
  nodeTypes: { organ: { color: { light: "#1d4ed8", dark: "#93c5fd" } } },
  edgeTypes: { part_of: { color: { light: "#7c2d12", dark: "#fdba74" } } },
});
const ON_LIGHT = ["#1d4ed8", "#111111", "#7c2d12", "#7c2d12"];
const ON_DARK = ["#93c5fd", "#eeeeee", "#fdba74", "#fdba74"];

// Of the node's fill and border, the edge's line and its head
const samples = () =>
  [...document.querySelectorAll("svg.skg-sample path")].flatMap((path) =>
    ["fill", "stroke"]
      .map((name) => path.getAttribute(name))
      .filter((color) => color !== null)
      .map(hex),
  );

test.each([
  ["a light drawing", LIGHT, ON_LIGHT],
  ["a dark drawing", DARK, ON_DARK],
  [
    "a transparent drawing with white names",
    { ...DARK, drawing: CLEAR },
    ON_DARK,
  ],
])(
  "on %s the samples have that side of each pair",
  async (_, ground, colors) => {
    grounded(ground);
    render(GraphLegend, { graphStyle });
    await tick();
    expect(samples()).toEqual(colors);
  },
);

test("the samples change with the ground, there and back", async () => {
  const turn = grounded(LIGHT);
  render(GraphLegend, { graphStyle });
  await tick();
  for (const [ground, colors] of [
    [DARK, ON_DARK],
    [LIGHT, ON_LIGHT],
  ] as const) {
    turn(ground);
    flushSync();
    await tick();
    expect(samples()).toEqual(colors);
  }
});
