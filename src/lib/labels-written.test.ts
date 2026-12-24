// How a label is written: where it is in view, how it lies on the page, and what the canvas is told for it. Which labels
// there are is for labels.test.ts and labels-chosen.test.ts.
import { expect, test, vi } from "vitest";
import { reachOf } from "./edge-line.ts";
import {
  COLUMN,
  NEAR,
  SIZE,
  stage,
  SURFACE,
  withFonts,
} from "../../test/label-stage.ts";

withFonts();

const ONE = { nodes: [{ id: "a", label: "Label a" }], edges: [] };
const AT = new Map([["a", { x: 0, y: 0 }]]);

// The view is 800 by 1600 px. The label is 56 px wide and about 19 high
test.each([
  ["in the middle", 400, 800, 1],
  ["cut at the left edge", -40, 800, 1],
  ["cut at the right edge", 780, 800, 1],
  ["cut at the top", 400, -6, 1],
  ["cut at the bottom", 400, 1606, 1],
  ["left of the view", -400, 800, 0],
  ["right of the view", 1200, 800, 0],
  ["above the view", 400, -100, 0],
  ["below the view", 400, 1700, 0],
])(
  "a label is written where any of it is in view, and only there: %s",
  (_, x, y, times) => {
    const { texts, text, pan } = stage(ONE, AT);
    const first = text("Label a")!;
    pan(x - first.x, y - first.y);
    expect(texts()).toHaveLength(times);
  },
);

test("a node without a label has none where it is marked, nor an empty plate", () => {
  const { look, mark, current } = stage(
    { nodes: [{ id: "a", label: "" }], edges: [] },
    AT,
  );
  mark("a", "selected", "isHovered");
  current("a");
  expect(look()).toEqual([]);
});

test("a label is level with its node, and its outline has round corners: sharp ones reach far beyond an M", () => {
  const { look, spot } = stage(ONE, AT);
  const written = look();
  expect(written).toHaveLength(2);
  for (const { y, join } of written) {
    expect(y).toBeCloseTo(spot("a").y, 10);
    expect(join).toBe("round");
  }
});

test("on a page that is written from right to left a label is still right of its node", () => {
  const { element, text, spot } = stage(ONE, AT);
  element.dir = "rtl";
  expect(text("Label a")!.x).toBeGreaterThan(spot("a").x + SIZE);
});

test("the canvas is as large on the page as the drawing, and made anew only for another size", () => {
  const { canvas, look, made, pan, resize } = stage();
  vi.stubGlobal("devicePixelRatio", 2);
  look();
  expect([canvas.style.width, canvas.style.height]).toEqual([
    "800px",
    "1600px",
  ]);
  const before = made();
  expect(before).toBeGreaterThan(0);
  pan(5, 5);
  look();
  expect(made()).toBe(before);
  resize(500, 900);
  look();
  expect([canvas.style.width, canvas.style.height]).toEqual(["500px", "900px"]);
});

test("nothing is left of the picture before, also on a page that is shown smaller", () => {
  const { look, pan } = stage(ONE, AT);
  vi.stubGlobal("devicePixelRatio", 0.5);
  expect(look()).toHaveLength(2);
  pan(5, 5);
  expect(look()).toHaveLength(2);
});

test("the labels are taken away with a drawing that is lost", () => {
  const { it, look, drawn } = stage();
  expect(look()).not.toEqual([]);
  it.clear();
  expect(drawn()).toEqual([]);
});

test("a label that fits no more once the web font has loaded is cut", () => {
  // One word, which no second line takes
  const label = "Label-of-160-pixels.";
  // A second node right of the first, between which the label has room cut and not in full
  const { look, loadFont } = stage(
    {
      nodes: [
        { id: "a", label },
        { id: "b", label: "" },
      ],
      edges: [],
    },
    new Map([...AT, ["b", { x: 300, y: 0 }]]),
  );
  const fill = () => look().find(({ does }) => does === "fill")!;
  expect(fill().text).toBe(label);
  loadFont();
  expect(fill().text).toMatch(/^Label.*…$/);
  expect(fill().width).toBeLessThanOrEqual(200);
});

// From a to b, 80 px to the right
test.each([
  ["a straight one", { path: "line" }, 0],
  ["a curved one", { path: "curved", curvature: 0.5 }, 20],
] as const)(
  "the label of the hovered edge is on its line, on a plate: %s",
  (_, line, above) => {
    const { look, spot, zoomTo, move, setLine, hoverEdge } = stage();
    move("b", { x: 10, y: 0 });
    zoomTo(NEAR);
    setLine(0, line);
    hoverEdge(0);
    const drawn = look();
    const [label] = drawn.filter(({ text }) => text === "is_a").slice(-1);
    expect(label.does).toBe("fill");
    expect(label.x + label.width / 2).toBeCloseTo(spot("a").x + 40, 6);
    expect(label.y).toBeCloseTo(spot("a").y - above, 6);
    const plates = drawn.filter(({ does }) => does === "plate");
    expect(plates).toMatchObject([{ colour: SURFACE }]);
    expect(plates[0].x).toBeLessThan(label.x);
  },
);

test("of two edges between the same nodes each has its label on its own side of the straight line", () => {
  const { text, spot, zoomTo, move, hoverEdge } = stage({
    nodes: COLUMN.nodes,
    edges: [
      { source: "a", target: "b", type: "is_a" },
      { source: "a", target: "b", type: "part_of" },
    ],
  });
  // So far away that both labels have room on one line
  move("b", { x: 20, y: 0 });
  zoomTo(NEAR);
  const above = (index: number, type: string) => {
    hoverEdge(index);
    return spot("a").y - text(type)!.y;
  };
  // Their control points are a quarter of their 160 pixels apart, and their middles half as far
  const sides = [above(0, "is_a"), above(1, "part_of")];
  expect(Math.abs(sides[0])).toBeCloseTo(10, 6);
  expect(sides[1]).toBeCloseTo(-sides[0], 6);
});

test("the label of a hovered loop is as far from its node as the loop reaches", () => {
  const { text, spot, hoverEdge } = stage({
    nodes: COLUMN.nodes,
    edges: [{ source: "a", target: "a", type: "loop" }],
  });
  hoverEdge(0);
  const { x, y, width } = text("loop")!;
  const node = spot("a");
  // The line of an edge is 2 px wide unless a style says otherwise
  expect(Math.hypot(x + width / 2 - node.x, y - node.y)).toBeCloseTo(
    SIZE * reachOf(SIZE, 2, 0),
    6,
  );
});

test("assistive technology hears neither the canvas nor the text that tells of another font", () => {
  const { it, canvas } = stage();
  expect(canvas.getAttribute("aria-hidden")).toBe("true");
  expect(it.sample.getAttribute("aria-hidden")).toBe("true");
  // In the drawing's font and with some letters, or it would not change its size with that; the stylesheet hides it
  expect(it.sample.className).toBe("skg-font");
  expect(it.sample.textContent).not.toBe("");
});
