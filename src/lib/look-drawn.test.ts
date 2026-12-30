// A look that was read is spread into GraphView and draws what the look it was written from draws.
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { api, type Look } from "../../test/looks.ts";
import type { GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Types as an application may have them that did not check its data
const DATA = {
  nodes: [
    { id: "a", label: "Heart", type: "organ", status: "draft", rank: 0 },
    { id: "b", label: "Valve", type: "part", status: "final", rank: 10 },
    { id: "c", label: "Cell", type: 7, data: { status: "draft" } },
    { id: "d", label: "Chest", type: "__proto__" },
  ],
  edges: [
    { source: "a", target: "b", type: "is_a" },
    { source: "a", target: "d", type: "part_of" },
    { source: "b", target: "a", type: "near" },
  ],
  label: "Anatomy",
} as unknown as GraphViewProps;

const LOOK: Look = {
  ...{ layout: "grid", labels: "pills", gestures: "shared" },
  ...{ controls: false, draggable: false },
  layoutOptions: { hierarchyTypes: ["is_a"], direction: "LR" },
  hidden: { node: [7], edge: ["near"] },
  typeLabels: { node: { organ: "Organ" }, edge: { is_a: "is a kind of" } },
  graphStyle: {
    node: { color: { light: "#111111", dark: "#eeeeee" }, size: 8 },
    nodeTypes: { organ: { shape: "square" } },
    nodeRules: [
      { by: "status", values: { draft: { color: "#ff0000" } } },
      { by: "rank", domain: [0, 10], range: { size: [6, 20] } },
    ],
    edge: { width: 3 },
    edgeTypes: { is_a: { line: "dashed", curved: true } },
  },
};

// All that is seen of it: what the drawing was told, and the page
async function drawn(look: Look) {
  const it = await drawnGraph({ ...DATA, ...look });
  const seen = {
    ...{ shown: it.shown(), styled: it.styled(), way: it.way() },
    ...{ gestures: it.gestures(), places: it.shown().map(it.spot) },
    page: document.body.textContent,
    buttons: [...document.querySelectorAll("button")].map(
      (button) => button.getAttribute("aria-label") ?? button.textContent,
    ),
  };
  it.leave();
  return seen;
}

test("a look that was read draws the same as the look it was written from", async () => {
  const { writeLook, readLook } = api();
  const { look, issues } = readLook(writeLook(LOOK));
  expect(issues).toEqual([]);
  const given = await drawn(LOOK);
  // The look has its effect: what is hidden is not there
  expect(given.shown).toEqual(["a", "b", "d"]);
  expect(await drawn(look)).toEqual(given);
});
