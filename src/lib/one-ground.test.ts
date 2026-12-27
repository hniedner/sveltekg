// One judgement of the ground for lines, states and pills: by what the drawing stands on, and where it lets the page
// through, by what the names are best read on.
import { afterEach, expect, test, vi } from "vitest";
import {
  CLEAR,
  DARK,
  LIGHT,
  pairGraph,
  type Ground,
} from "../../test/pair-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const AT = { a: { x: 0, y: 0 }, b: { x: 400, y: 300 } };
const EDGES = [{ source: "a", target: "b" }];
// What the drawing has of itself: an edge's colour, and of a hovered and a muted node
const looks = async (ground: Ground) => {
  const graph = await pairGraph(AT, { edges: EDGES }, ground);
  return {
    hovered: graph.nodes("borderColor", { pointed: true }).a,
    mutedNode: graph.nodes("color", { muted: true }).a,
    hoveredEdge: graph.edges({ isHovered: true })[0],
    mutedEdge: graph.edges({ muted: true })[0],
  };
};
const ON_DARK = {
  hovered: "#f9fafb",
  mutedNode: "#374151",
  hoveredEdge: "#f9fafb",
  mutedEdge: "#374151",
};
const ON_LIGHT = {
  hovered: "#111827",
  mutedNode: "#e5e7eb",
  hoveredEdge: "#111827",
  mutedEdge: "#e5e7eb",
};

test.each([
  [
    "a transparent drawing with white names",
    { ...DARK, drawing: CLEAR },
    ON_DARK,
  ],
  [
    "a transparent drawing with dark names",
    { ...LIGHT, drawing: CLEAR },
    ON_LIGHT,
  ],
  [
    "a grey just brighter than half",
    { ...LIGHT, drawing: "rgb(129, 129, 129)" },
    ON_LIGHT,
  ],
  [
    "a grey just darker than half",
    { ...LIGHT, drawing: "rgb(127, 127, 127)" },
    ON_DARK,
  ],
  [
    "a strong blue, on which light lines are seen better",
    { ...LIGHT, drawing: "rgb(59, 130, 246)" },
    ON_DARK,
  ],
  [
    "a thin black that lets a white page through",
    { ...LIGHT, drawing: "rgba(0, 0, 0, 0.3)" },
    ON_LIGHT,
  ],
  [
    "a thick black over a white page",
    { ...LIGHT, drawing: "rgba(0, 0, 0, 0.7)" },
    ON_DARK,
  ],
])("%s has the lines and the states of its ground", async (_, on, expected) => {
  expect(await looks(on)).toEqual(expected);
});
