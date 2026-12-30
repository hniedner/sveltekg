// The legend's samples, measured from their markup. Beside the drawing's own pixels: site/browser/legend.spec.ts
import { render } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { apart, area, boxOf, lengths, ringsOf } from "../../test/svg-path.ts";
import { GraphLegend, type EdgeStyle, type NodeStyle } from "./index.ts";
import { OCTAGON } from "./octagon.ts";

// Each path of the one sample with its paint: all there is of it, as it has no role
function paths(props: {
  node?: Partial<NodeStyle>;
  edge?: Partial<EdgeStyle>;
}): Record<string, string>[] {
  const { container } = render(GraphLegend, {
    graphStyle: {
      nodeTypes: props.node && { one: props.node },
      edgeTypes: props.edge && { one: props.edge },
    },
  });
  return [...container.querySelectorAll("svg > *")].map((path) =>
    Object.fromEntries([...path.attributes].map((it) => [it.name, it.value])),
  );
}
const FILL = "#d00000";
const RIM = "#ffd000";
const node = (style: Partial<NodeStyle>) =>
  paths({ node: { color: FILL, borderColor: RIM, ...style } });

const shapeOf = (shape: NodeStyle["shape"]) => {
  const rings = ringsOf(node({ shape })[0].d);
  expect(rings).toHaveLength(1);
  return rings[0];
};

// Of a node with a radius of 10, as the drawing has it
const EIGHTH = 20 * OCTAGON.inradiusFactor;
test.each([
  ["circle", 20, 20, 100 * Math.PI],
  ["square", 20, 20, 400],
  ["diamond", 20, 20, 200],
  ["triangle", 10 * Math.sqrt(3), 15, 75 * Math.sqrt(3)],
  ["octagon", EIGHTH, EIGHTH, 200 * Math.SQRT2],
  // Half as wide again as it is high, less its round corners
  ["rectangle", 20, 40 / 3, 800 / 3 - 4 * (4 - Math.PI)],
] as const)(
  "the sample of a %s is as large as its node, and upright",
  (shape, width, height, covers) => {
    const ring = shapeOf(shape);
    const { left, right, top, bottom } = boxOf(ring);
    expect(right - left).toBeCloseTo(width, 1);
    expect(bottom - top).toBeCloseTo(height, 1);
    expect(left + right).toBeCloseTo(0, 5);
    expect(Math.abs(area(ring) - covers)).toBeLessThan(1);
  },
);

test.each([
  ["square", 4, 2],
  ["diamond", 4, 1],
  ["triangle", 3, 1],
  ["octagon", 8, 2],
] as const)(
  "the sample of a %s has %i corners, all alike around its middle, and %i of them at the top",
  (shape, corners, highest) => {
    const ring = shapeOf(shape);
    expect(ring).toHaveLength(corners);
    const [far, ...others] = ring.map(([x, y]) => Math.hypot(x, y));
    for (const other of others) expect(other).toBeCloseTo(far, 1);
    // As long as those of a regular shape, whose corners are in their order around it
    const side = 2 * far * Math.sin(Math.PI / corners);
    for (const length of lengths(ring)) expect(length).toBeCloseTo(side, 1);
    const { top } = boxOf(ring);
    expect(ring.filter(([, y]) => y - top < 0.01)).toHaveLength(highest);
  },
);

const SHAPES = [
  "circle",
  "square",
  "diamond",
  "triangle",
  "octagon",
  "rectangle",
] as const;

test.each(SHAPES)(
  "a %s with a border has it over its colour, inside its outline, as thick for its size as the node's",
  (shape) => {
    for (const [size, borderWidth, wanted] of [
      [20, 4, 2],
      [5, 1, 2],
      [10, 1, 1],
    ]) {
      const [fill, border, ...more] = node({ shape, size, borderWidth });
      expect(more).toEqual([]);
      expect([fill.fill, border.fill]).toEqual([FILL, RIM]);
      // What is between the two rings
      expect(border["fill-rule"]).toBe("evenodd");
      const [whole] = ringsOf(fill.d);
      const [outer, inner, ...others] = ringsOf(border.d);
      expect(others).toEqual([]);
      expect(outer).toEqual(whole);
      const thick = Math.min(...apart(outer)) - Math.min(...apart(inner));
      expect(thick).toBeCloseTo(wanted, 1);
    }
  },
);

test.each([
  ...SHAPES.map((shape) => [shape, 20] as const),
  ...SHAPES.map((shape) => [shape, 50] as const),
  // More than half its height, less than half its width
  ["rectangle", 15],
] as const)(
  "a %s of 20 px with a border of %i px, which leaves no room for its colour, is all border",
  (shape, borderWidth) => {
    const [, border] = node({ shape, size: 20, borderWidth });
    const [, inner] = ringsOf(border.d);
    expect(area(inner)).toBeCloseTo(0, 5);
  },
);

test("a node without a border has none in its sample", () => {
  expect(node({ borderWidth: 0 }).map(({ fill }) => fill)).toEqual([FILL]);
});

test.each([
  [3, 3],
  [8, 8],
  // The drawing has none thinner
  [0, 1],
  [0.5, 1],
  // Any wider and the head would not show, or not fit
  [12, 12],
  [40, 12],
])(
  "the sample of an edge %f px wide is a line of %i px in its type's colour, with an arrow head that shows beside it",
  (width, wanted) => {
    const [line, head, ...more] = paths({ edge: { color: FILL, width } });
    expect(more).toEqual([]);
    expect([line.stroke, head.fill]).toEqual([FILL, FILL]);
    expect(Number(line["stroke-width"])).toBe(wanted);
    const { top, bottom } = boxOf(ringsOf(head.d)[0]);
    expect(top).toBe(-bottom);
    expect(bottom).toBeGreaterThan(wanted / 2 + 2);
    // Half the sample's height
    expect(bottom).toBeLessThanOrEqual(12);
  },
);

const patternOf = (line: EdgeStyle["line"], width = 1.5) =>
  paths({ edge: { color: FILL, line, width } }).map(
    (part) => part["stroke-dasharray"],
  );

test("the sample of an edge has the kind of its line, and its head is whole", () => {
  expect(patternOf("solid")).toEqual([undefined, undefined]);
  expect(paths({ edge: { color: FILL } })[0]).not.toHaveProperty(
    "stroke-dasharray",
  );
  const [dashed, head] = patternOf("dashed", 1);
  expect(dashed).toBe("4 3");
  expect(head).toBeUndefined();
  expect(patternOf("dotted", 1)[0]).toBe("1 2");
});

test.each([1, 1.5, 3, 12, 40])(
  "the sample of a dashed or dotted edge %f px wide has gaps enough to tell it from a solid one, and its dashes are longer than its dots",
  (width) => {
    const [dashed, dotted] = (["dashed", "dotted"] as const).map((line) => {
      const [dash, gap] = patternOf(line, width)[0].split(" ").map(Number);
      const long = 25;
      // As long as the line of the sample: three pieces with two gaps between them at least
      expect(3 * dash + 2 * gap).toBeLessThanOrEqual(long + 0.01);
      expect(gap).toBeGreaterThanOrEqual(2);
      return dash;
    });
    expect(dashed).toBeGreaterThan(2 * dotted);
    // As in the drawing, where the line is 4 widths and the gap 3
    const [dash, gap] = patternOf("dashed", width)[0].split(" ").map(Number);
    expect(dash / gap).toBeCloseTo(4 / 3, 5);
    expect(dash).toBeCloseTo(4 * Math.min(width, 25 / 18), 5);
  },
);
