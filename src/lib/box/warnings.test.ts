// What counts as a box that will not be read well, at the rule itself: which places overlap and which letters are pale.
// That a developer is told of it in a graph, and once: node-boxes.test.ts.
import { afterEach, expect, test, vi } from "vitest";
import type { GraphColor, GraphNode } from "../types.ts";
import type { BoxStyles } from "./styles.ts";
import { TOOLS } from "./tools.ts";
import { Warnings } from "./warnings.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const warnings = () =>
  vi.spyOn(console, "warn").mockImplementation(() => undefined);

/** Boxes by their middles and sizes */
type Box = [x: number, y: number, w?: number, h?: number];

function placedFar(boxes: readonly Box[]): void {
  const places = new Map(boxes.map(([x, y], i) => [String(i), { x, y }]));
  new Warnings(TOOLS).places(places, (id) => {
    const [, , w = 100, h = 20] = boxes[Number(id)];
    return { w, h } as ReturnType<Parameters<Warnings["places"]>[1]>;
  });
}

test.each<[string, Box[]]>([
  [
    "are side by side and touch",
    [
      [1000, 500],
      [1100, 500],
    ],
  ],
  [
    "are one above the other and touch",
    [
      [1000, 500],
      [1000, 520],
    ],
  ],
  [
    "stand in one column, far apart",
    [
      [1000, 500],
      [1000, 900],
    ],
  ],
  [
    "stand in one row, far apart",
    [
      [1000, 500],
      [1900, 500],
    ],
  ],
  [
    "of two widths touch",
    [
      [1000, 500],
      [1060, 500, 20],
    ],
  ],
  [
    "of two heights touch",
    [
      [1000, 500],
      [1000, 560, 100, 100],
    ],
  ],
])("no warning of boxes that %s", (_, boxes) => {
  const warned = warnings();
  placedFar(boxes);
  expect(warned).not.toHaveBeenCalled();
});

test.each<[string, Box[]]>([
  [
    "that are a pixel into each other sideways",
    [
      [1000, 500],
      [1099, 500],
    ],
  ],
  [
    "that are a pixel into each other in height",
    [
      [1000, 500],
      [1000, 519],
    ],
  ],
  [
    "of which two lie on each other, given with a far one between them",
    [
      [1000, 500],
      [3000, 500],
      [1000, 500],
    ],
  ],
  [
    "of which two pairs lie on each other, given from right to left",
    [
      [3000, 500],
      [2000, 500],
      [1000, 500],
      [3000, 500],
      [1000, 500],
    ],
  ],
])("a warning of boxes %s", (_, boxes) => {
  const warned = warnings();
  placedFar(boxes);
  expect(warned).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining("overlap"),
  );
});

/** Whether a developer is warned of the letters of a graph of these nodes, of which "dot" is no box */
function lettersWarned(
  text: GraphColor,
  fill: GraphColor,
  ids: readonly string[] = ["box"],
): boolean {
  const warned = warnings();
  const boxes = {
    of: ({ id }: Pick<GraphNode, "type"> & { id?: string }) =>
      id === "dot" ? undefined : { textColor: text },
    styleOf: () => ({ color: fill }),
  } as unknown as Pick<BoxStyles, "of" | "styleOf">;
  const nodes = ids.map((id) => ({ id, label: id }));
  new Warnings(TOOLS).colors({ nodes, edges: [] }, boxes);
  const said = warned.mock.calls.map(String).join();
  vi.restoreAllMocks();
  return said.includes("textColor");
}

const PALE = "#888888";
const GREY = "#999999";

test.each<[string, boolean, GraphColor, GraphColor, string[]?]>([
  ["of grey on grey", true, PALE, GREY],
  [
    "on a see-through fill, through which the ground shows",
    false,
    PALE,
    "#99999980",
  ],
  [
    "pale only in the dark scheme",
    true,
    { light: "#000000", dark: PALE },
    { light: "#ffffff", dark: GREY },
  ],
  [
    "clear in both schemes",
    false,
    { light: "#000000", dark: "#ffffff" },
    { light: "#ffffff", dark: "#000000" },
  ],
  ["of one box beside a node that is none", true, PALE, GREY, ["box", "dot"]],
])("letters %s are warned of: %s", (_, warned, text, fill, ids) => {
  expect(lettersWarned(text, fill, ids)).toBe(warned);
});
