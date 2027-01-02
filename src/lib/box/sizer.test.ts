// The boxes of a graph, measured: what each shows, and what the drawing is told of it on a ground.
import { expect, test } from "vitest";
import type { GraphStyle } from "../types.ts";
import { Sizer } from "./sizer.ts";
import { boxStyles } from "./styles.ts";
import { TOOLS } from "./tools.ts";

// A character is 10 px wide and a line 12 px high
const ruler = {
  width: (text: string) => 10 * text.length,
  height: 12,
  font: 10,
};
const data = {
  nodes: [
    { id: "a", label: "abcdefghij klm", type: "term", code: "C9" },
    { id: "b", label: "xy", type: "term" },
    { id: "dot", label: "Organ" },
  ],
  edges: [],
};

function measured(term: object, box: object = {}, nodes = data.nodes) {
  const graphStyle: GraphStyle = { nodeTypes: { term: { box, ...term } } };
  const shown = { nodes, edges: [] };
  const sized = new Sizer(TOOLS).measure(
    shown,
    boxStyles({ graphStyle }, shown),
    ruler,
  );
  const dressed = (
    look: { color: string; states?: object },
    surface?: number[],
    ground: "light" | "dark" = "light",
  ) => {
    const states = { hovered: {}, selected: {}, muted: {}, ...look.states };
    return sized.dress(nodes[0], { color: look.color, states }, {
      ground,
      surface,
    } as never);
  };
  return { sized, dressed };
}

test("each box has its name and its note, broken to the widest that the look allows", () => {
  const { sized } = measured({}, { noteBy: "code", maxWidth: 140 });
  // 112 px of text: the name on two lines, and the note on a third
  expect(sized.of("a")).toMatchObject({ w: 128, h: 54 });
  expect(sized.of("b")).toMatchObject({ w: 48, h: 30 });
  expect(sized.of("dot")).toBeUndefined();
  expect(sized.isAny).toBe(true);
});

/** The lines of a box as they are painted at 1:1 */
function rowsOf({ sized }: ReturnType<typeof measured>): string[] {
  const rows: string[] = [];
  const context = {
    canvas: { width: 400, height: 300 },
    setTransform: () => undefined,
    fillText: (row: string) => void rows.push(row),
  } as unknown as CanvasRenderingContext2D;
  sized.of("a")!.write(context, ruler.height, {
    ...{ x: 200, y: 150, share: 1, fill: "#000000", ink: "#ffffff" },
    ...{ border: { color: "#000000", width: 0 }, muted: false },
  });
  return rows;
}

const FIVE = "aaaaa bbbbb ccccc ddddd eeeee";

// 60 px of text: one of these words on a line
test.each<[string, object, string[], boolean]>([
  ["no maxLines", {}, [...FIVE.split(" "), "C9"], false],
  ["a maxLines of 1", { maxLines: 1 }, ["aaaaa…", "C9"], true],
  ["a maxLines of 2", { maxLines: 2 }, ["aaaaa", "bbbbb…", "C9"], true],
  ["a maxLines of 50", { maxLines: 50 }, [...FIVE.split(" "), "C9"], false],
])(
  "with %s, a box has these lines of its name, and its note under them",
  (_, limit, rows, isCut) => {
    const nodes = [{ id: "a", label: FIVE, type: "term", code: "C9" }];
    const box = { noteBy: "code", maxWidth: 88, ...limit };
    const found = measured({}, box, nodes);
    expect(rowsOf(found)).toEqual(rows);
    expect(found.sized.of("a")).toMatchObject({
      h: rows.length * ruler.height + 18,
      isCut,
    });
    expect(found.sized.issues).toEqual([]);
  },
);

test("a graph none of whose nodes is a box has no boxes", () => {
  const dots = [{ id: "dot", label: "Organ" }];
  const { sized } = measured({}, {}, dots);
  expect(sized.isAny).toBe(false);
});

test("the drawing is told of a box by its longer side, with its proportion and its corners", () => {
  const { sized, dressed } = measured({});
  // 168 by 30 px
  expect(dressed({ color: "#112233" })).toMatchObject({
    ...{ box: sized.of("a"), size: 84, boxRatio: 5.6 },
    boxCorner: 6 / 84,
    color: "#112233",
  });
});

test("other sizes are told from the same ones", () => {
  const keyOf = (maxWidth: number) => measured({}, { maxWidth }).sized.key;
  expect(keyOf(140)).toBe(keyOf(140));
  expect(keyOf(140)).not.toBe(keyOf(80));
});

test.each([
  ["covers", "#112233", undefined, "#112233"],
  [
    "is seen through, over the ground",
    "rgba(0, 0, 0, 0.5)",
    [255, 0, 0],
    "rgb(128, 0, 0)",
  ],
  [
    "is seen through, over white where no ground is told",
    "rgba(0, 0, 0, 0.5)",
    undefined,
    "rgb(128, 128, 128)",
  ],
])("a fill that %s lets no line show through", (_, color, surface, fill) => {
  const { dressed } = measured({});
  expect(dressed({ color }, surface).color).toBe(fill);
});

test("a state changes the colours of a box and the width of its border, and nothing else, and its fill covers too", () => {
  const states = {
    hovered: { color: "rgba(0, 0, 0, 0.5)", size: 99 },
    selected: { borderColor: "#445566", borderWidth: 3 },
    muted: {},
  };
  const dressed = measured({}).dressed(
    { color: "#112233", states },
    [255, 0, 0],
  );
  expect(dressed.states).toStrictEqual({
    hovered: { color: "rgb(128, 0, 0)" },
    selected: { borderColor: "#445566", borderWidth: 3 },
    muted: {},
  });
});

test.each([
  ["light", "#101010"],
  ["dark", "#f0f0f0"],
] as const)(
  "on a %s ground the letters are in the text colour of that ground",
  (ground, ink) => {
    const textColor = { light: "#101010", dark: "#f0f0f0" };
    const { dressed } = measured({}, { textColor });
    expect(dressed({ color: "#112233" }, undefined, ground).ink).toBe(ink);
  },
);

test.each([
  ["has a fill", "#112233", undefined, undefined],
  ["is text alone", "rgba(0, 0, 0, 0)", "#123456", "#123456"],
  [
    "is text alone without a text colour",
    "rgba(0, 0, 0, 0)",
    undefined,
    "rgb(0, 0, 0)",
  ],
])(
  "on the overview map a box that %s is seen",
  (_, color, textColor, onMap) => {
    const { dressed } = measured({}, { textColor });
    expect(dressed({ color }).mapColor).toBe(onMap);
  },
);
