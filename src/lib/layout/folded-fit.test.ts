// The radial layout in one column in the height and width of its view: what it leaves free, and where names end.
import { expect, test } from "vitest";
import { edgesOf, ids, NARROW } from "../../../test/radial-draws.ts";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";
import { Positions } from "./positions.ts";

const under = (count: number) =>
  ids("child", count).map((id) => `${id}>middle`);
const over = (count: number) => ids("up", count).map((id) => `middle>${id}`);
// A chain of so many above the middle
const chain = (count: number) =>
  ids("up", count).map((id, i) => `${i === 0 ? "middle" : `up${i - 1}`}>${id}`);

const seenIn = (letters = 1) => ({
  width: (text: string) => 7 * text.length,
  line: 16,
  view: NARROW,
  letters,
});

// Names of so many letters: of the middle and what is above it, and of all others
function draw(edges: string[], letters = 1, middle = 10, other = 40) {
  const all = edgesOf(...edges);
  const data: GraphData = {
    nodes: [
      ...new Set(["middle", ...all.flatMap((e) => [e.source, e.target])]),
    ].map((id) => ({
      id,
      label: "m".repeat(/^(middle|up)/.test(id) ? middle : other),
    })),
    edges: all,
  };
  const drawn = arrange(
    data,
    "radial",
    { center: ["middle"], hierarchyTypes: ["is_a"] },
    seenIn(letters),
  );
  const places = [...drawn.places.values()];
  expect(places.every(({ x }) => x >= 0)).toBe(true);
  const ys = places.map(({ y }) => y);
  const sizes = drawn.sizes!;
  // On the screen: in pixels
  const height = ((Math.max(...ys) - Math.min(...ys)) / sizes.scale) * letters;
  return {
    ...drawn,
    scale: sizes.scale,
    row: sizes.row / sizes.scale,
    rank: sizes.rank / sizes.scale,
    free: NARROW.height - height,
  };
}

test.each([
  [3, 0],
  [12, 0],
  [20, 1],
  [8, 3],
  [22, 0],
  [24, 0],
  [20, 4],
  [40, 0],
  [40, 3],
  [70, 3],
])(
  "%i neighbours and %i ranks above fill the height of a narrow view, with room left at both ends",
  (count, ranks) => {
    const { free, row, rank, scale } = draw([...under(count), ...chain(ranks)]);
    const all = count + ranks;
    // Something is left free at both ends
    expect(free).toBeGreaterThan(40);
    expect(row).toBeLessThan(48);
    // Rows that have room to spare take up most of the height
    if (row < 30) expect(free).toBeLessThan(0.4 * NARROW.height);
    // Drawn smaller only where rows as high as the letters do not fit
    if (scale > 1.001) expect(16 * all).toBeGreaterThan(NARROW.height - 150);
    else expect(row).toBeGreaterThan(0.8 * 16);
    if (14 * (all + 5) <= NARROW.height - 100) expect(scale).toBeCloseTo(1);
    // The name of the middle has the height of a line to itself
    expect(rank).toBeGreaterThan(0.95 * 16);
    expect(rank).toBeGreaterThan(row);
  },
);

test("however many neighbours there are, a step is as wide on the screen, and names run to the same place in the view", () => {
  const measured = [3, 30, 70].map((count) => {
    const { places, names, scale } = draw([...under(count), "deep>child0"]);
    const steps = under(count).map(
      (_, i) => places.get(`child${i}`)!.x / scale,
    );
    const end = places.get("deep")!.x / scale + names!.get("deep")!.width;
    // Where rows are close some stand further out than the first of a row
    return { step: Math.min(...steps), end };
  });
  for (const { step, end } of measured) {
    expect(step).toBeCloseTo(measured[0].step);
    expect(end).toBeCloseTo(measured[0].end);
    expect(end).toBeLessThan(NARROW.width);
    expect(end).toBeGreaterThan(0.7 * NARROW.width);
  }
});

const rows = under(29);

// The letters of the middle's name, which is the first, and of the others: whether it would run under the buttons at the
// right of the view
test.each([
  ["a short first name", 5, 10, false],
  ["a long first name", 35, 10, true],
  [
    "a first name with longer ones below, which move the picture left",
    25,
    45,
    false,
  ],
])(
  "with %s the first name stands below the buttons only if it would run under them",
  (_, first, other, isUnder) => {
    const [reaching, clear] = [40, 5].map(
      (letters) => draw(rows, 1, letters, other).free,
    );
    expect(reaching).toBeGreaterThan(clear);
    const { free } = draw(rows, 1, first, other);
    expect(free).toBeCloseTo(isUnder ? reaching : clear);
  },
);

// Smaller letters leave the view room for longer names, and the buttons are as they were
test("with smaller letters a long first name still stands below the buttons", () => {
  const [reaching, clear] = [40, 5].map(
    (letters) => draw(under(34), 0.8, letters, 16).free,
  );
  expect(reaching).toBeGreaterThan(clear);
});

// What stands above and below the middle after a change, in the same narrow view
function grown(before: string[], after: string[]) {
  const positions = new Positions();
  positions.seen = () => seenIn();
  const draw = (edges: string[]) => {
    const all = edgesOf(...edges);
    const data = {
      nodes: [
        ...new Set(["middle", ...all.flatMap((e) => [e.source, e.target])]),
      ].map((id) => ({ id, label: `the made-up name of ${id}` })),
      edges: all,
    };
    const { positions: places } = positions.update(data, "radial", {
      center: ["middle"],
      hierarchyTypes: ["is_a"],
    });
    return new Map(places);
  };
  draw(before);
  const places = draw(after);
  const middle = places.get("middle")!.y;
  return ids("up", 70).filter((id) => places.get(id)!.y > middle).length;
}

test("where their type is named, what stood above the middle stands above it again, however many come to it, and else none goes up", () => {
  expect(grown([...under(3), ...over(2)], [...under(3), ...over(70)])).toBe(70);
  // Drawn anew, so many are no longer told apart above the middle: and a graph that had none there gets none
  expect(grown(under(3), [...under(3), ...over(70)])).toBe(0);
});
