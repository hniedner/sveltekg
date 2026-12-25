// From which size on a graph is seen whole with smaller nodes and letters, and how they grow as the view comes closer.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import { toGraph } from "./graph.ts";
import { keepSingles, lettersAt, mostAt } from "./legible.ts";
import { resolveStyles } from "./style.ts";

const VIEW = { width: 1280, height: 720 };

test.each([
  ["20 nodes, which have room", 20, 1, false],
  ["40 nodes, the most that have room", 40, 1, false],
  ["41 nodes", 41, 1, true],
  ["150 nodes", 150, 1, true],
  ["151 nodes, which are dots", 151, 1, false],
  ["100 nodes", 100, 1, true],
  ["400 nodes, which are dots in any case", 400, 1, false],
  ["100 nodes, much closer", 100, 0.1, false],
])(
  "%s: drawn smaller where the graph is whole: %#",
  (_, count, ratio, isSmaller) => {
    const most = mostAt(count, VIEW, ratio);
    if (isSmaller) expect(most).toBeLessThan(1);
    else expect(most).toBe(1);
  },
);

test.each([
  ["where the graph is whole", 1, 0.8],
  ["further out", 2, 0.8],
  ["a little closer, in step with the distances", 0.9, 0.8 / 0.9],
  ["closer, at their size and no larger", 0.5, 1],
])("letters that are 0.8 of their size %s", (_, ratio, expected) => {
  expect(lettersAt(0.8, ratio)).toBeCloseTo(expected, 10);
});

test("an ordinary node that is asked for its size on the way of the camera has nothing drawn anew", () => {
  let share = 1;
  const drawn: string[][] = [];
  const it = keepSingles(
    () => share,
    () => true,
    (keys) => drawn.push(keys),
  );
  const data = graph("n0");
  const places = new Map([["n0", { x: 0, y: 0 }]]);
  const [node] = toGraph(data, resolveStyles(data, {}), places).mapNodes(
    (_, each) => each,
  );
  const plain = {
    pointed: false,
    selected: false,
    spotlit: false,
    muted: false,
  };
  it.mark(["1"]);
  share = 0.2;
  it.size(node, plain);
  share = 1;
  it.drawn();
  expect(drawn).toEqual([]);
});
