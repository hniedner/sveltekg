// What the clicks the drawing library tells of are to the application. It calls any second release within its time a
// double click, also after a drag and on another node.
import { expect, test, vi } from "vitest";
import type { Under } from "./drawing-types.ts";
import { Pointer } from "./pointer.ts";

const heart = { id: "heart", label: "Heart" };
const lung = { id: "lung", label: "Lung" };
const edge = { edge: { source: "heart", target: "lung" } };
const background = {};
const here = { x: 10, y: 10 };
const event = new MouseEvent("click");

function pointer(handled = true) {
  const heard: string[] = [];
  const it = new Pointer({
    click: (node, { additive }) =>
      heard.push(`click ${node.id}${additive ? " additive" : ""}`),
    dblclick: (node) => {
      heard.push(`double click ${node.id}`);
      return handled;
    },
    background: () => heard.push("background"),
  });
  const click = (under: Under) => {
    it.press(here, under);
    it.click(event);
  };
  const double = (under: Under) => {
    it.press(here, under);
    it.double(event, () => heard.push("no zoom"));
  };
  return { it, heard, click, double };
}

test.each([
  [{}, "click heart"],
  [{ ctrlKey: true }, "click heart additive"],
  [{ metaKey: true }, "click heart additive"],
  [{ shiftKey: true }, "click heart additive"],
  [{ altKey: true }, "click heart"],
])("a click with %j is a %s", (keys, expected) => {
  const { it, heard } = pointer();
  it.press(here, { node: heart });
  it.click(new MouseEvent("click", keys));
  expect(heard).toEqual([expected]);
});

test("a click beside the nodes is one on the background, a click on an edge is none", () => {
  const { heard, click } = pointer();
  click(background);
  click(edge);
  expect(heard).toEqual(["background"]);
});

test.each([
  [true, ["click heart", "click heart", "double click heart", "no zoom"]],
  [false, ["click heart", "click heart", "double click heart"]],
])(
  "a double click on a node is its two clicks and the double click; it zooms only where nobody listens (listens: %s)",
  (handled, expected) => {
    const { heard, click, double } = pointer(handled);
    click({ node: heart });
    double({ node: heart });
    expect(heard).toEqual(expected);
  },
);

test.each([
  [{}, false],
  [{ ctrlKey: true }, true],
  [{ metaKey: true }, true],
  [{ shiftKey: true }, true],
])(
  "a double click whose second click has %j is told with additive %s",
  (keys, additive) => {
    const dblclick = vi.fn(() => true);
    const it = new Pointer({ click: vi.fn(), dblclick, background: vi.fn() });
    it.press(here, { node: heart });
    it.click(event);
    it.press(here, { node: heart });
    it.double(new MouseEvent("click", keys), vi.fn());
    expect(dblclick.mock.calls).toEqual([[heart, { additive }]]);
  },
);

test("a double click beside the nodes is two clicks there, and zooms", () => {
  const { heard, click, double } = pointer();
  click(background);
  double(background);
  expect(heard).toEqual(["background", "background"]);
});

test.each<[string, Under, Under, string[]]>([
  [
    "another node",
    { node: heart },
    { node: lung },
    ["click heart", "click lung", "no zoom"],
  ],
  [
    "the background",
    { node: heart },
    background,
    ["click heart", "background", "no zoom"],
  ],
  ["an edge", background, edge, ["background", "no zoom"]],
])(
  "a quick click on %s is a click of its own",
  (_, first, second, expected) => {
    const { heard, click, double } = pointer();
    click(first);
    double(second);
    expect(heard).toEqual(expected);
  },
);

test("a node is the same one in new data, as when the application answers the first click with a change", () => {
  const { heard, click, double } = pointer();
  click({ node: heart });
  double({ node: { ...heart } });
  expect(heard).toEqual([
    "click heart",
    "click heart",
    "double click heart",
    "no zoom",
  ]);
});

test.each<[Under, string]>([
  [{ node: heart }, "click heart"],
  [background, "background"],
])(
  "a click, a drag and a quick click after it are two clicks and no double click",
  (under, clicked) => {
    const { it: pointed, heard, click, double } = pointer();
    click(under);
    // The library tells of no click at the end of a drag, but counts it
    pointed.press(here, under);
    double(under);
    expect(heard).toEqual([clicked, clicked, "no zoom"]);
  },
);

test("a click is that of the node as it is by then, and none where it has gone since the press", () => {
  const { heard, double } = pointer();
  const renamed = { ...heart, label: "The heart" };
  double({ node: lung, now: () => ({ node: renamed }) });
  double({ node: lung, now: () => ({ node: renamed }) });
  double({ node: heart, now: () => undefined });
  expect(heard).toEqual([
    "click heart",
    "no zoom",
    "click heart",
    "double click heart",
    "no zoom",
    "no zoom",
  ]);
});

test("a press that is told once more is on what it was on, though the drawing has moved in between", () => {
  const { it, heard } = pointer();
  it.press(here, { node: heart });
  it.again();
  it.press(here, { node: lung });
  it.click(event);
  it.press(here, { node: lung });
  it.click(event);
  expect(heard).toEqual(["click heart", "click lung"]);
});

test.each([
  ["another end", { source: "heart", target: "chest" }, ["no zoom"]],
  ["another type", { ...edge.edge, type: "part_of" }, ["no zoom"]],
  ["another id", { ...edge.edge, id: "2" }, ["no zoom"]],
  ["nothing else, as another object", { ...edge.edge }, []],
])(
  "quick clicks on two lines, the second with %s: only those on one line are a double click, which zooms",
  (_, second, expected) => {
    const { heard, click, double } = pointer();
    click(edge);
    double({ edge: second });
    expect(heard).toEqual(expected);
  },
);

test("a press that is told once more is one: the click after it is the second of a double click", () => {
  const { it, heard, click, double } = pointer();
  click({ node: heart });
  it.press(here, { node: heart });
  it.again();
  double({ node: heart });
  expect(heard).toEqual([
    "click heart",
    "click heart",
    "double click heart",
    "no zoom",
  ]);
});

test("a double click on what has gone since its press does not zoom", () => {
  const { heard, double } = pointer();
  double({ node: heart, now: () => undefined });
  expect(heard).toEqual(["no zoom"]);
});

test("a node that the application takes away at the second click is told of no double click", () => {
  let isThere = true;
  let clicks = 0;
  const dblclick = vi.fn(() => true);
  const it = new Pointer({
    click: () => {
      clicks += 1;
      isThere = clicks < 2;
    },
    dblclick,
    background: vi.fn(),
  });
  const under: Under = {
    node: heart,
    now: () => (isThere ? { node: heart } : undefined),
  };
  it.press(here, under);
  it.click(event);
  it.press(here, under);
  expect(() => it.double(event, vi.fn())).not.toThrow();
  expect(clicks).toBe(2);
  expect(dblclick).not.toHaveBeenCalled();
});

test.each([
  [10, 0, false],
  [0, -10, false],
  [11, 0, true],
  [8, 8, true],
])(
  "a pointer that is let go %s px beside and %s px below where it was pressed has moved: %s",
  (x, y, moved) => {
    const { it } = pointer();
    it.press(here, { node: heart });
    expect(it.hasMoved({ x: here.x + x, y: here.y + y })).toBe(moved);
  },
);
