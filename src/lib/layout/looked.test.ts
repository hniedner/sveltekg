// Where a graph of boxes stays as it grows or shrinks: at the rows that the reader looks at. As it is drawn:
// site/browser/content-height.spec.ts
import { beforeAll, expect, test } from "vitest";
import { laid, type Scene } from "../../../test/box-ranks.ts";
import { fetched } from "./loaded.ts";
import { Positions } from "./positions.ts";

beforeAll(() => fetched("hierarchy"));

const WIDTHS = { LR: 1140, TB: 366 };
type Direction = keyof typeof WIDTHS;

const rows = (group: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${group}${i}`);
const FEW = [...rows("p", 8), "more"];
const ALL = rows("p", 60);

function scene(
  list: readonly string[],
  direction: Direction,
  type = "term",
): Scene {
  const under = [
    ...["a", "list", "z"].map((id) => ({ id, over: "root" })),
    ...list.map((id) => ({ id, over: "list" })),
    ...rows("z", 3).map((id) => ({ id, over: "z" })),
  ];
  const ids = ["root", ...under.map(({ id }) => id)];
  return {
    data: {
      nodes: ids.map((id) => ({ id, type, label: `Name of ${id}` })),
      edges: under.map(({ id, over }) => ({ source: over, target: id })),
    },
    graphStyle: { nodeTypes: { term: { box: {} } } },
    options: { direction },
    view: { width: WIDTHS[direction], height: 720 },
  };
}

// How far each node has gone as the list got others while these were in view
function gone(
  before: readonly string[],
  after: readonly string[],
  seen: readonly string[],
  direction: Direction,
  { drag, type }: { drag?: string; type?: string } = {},
) {
  const positions = new Positions();
  const first = laid(scene(before, direction, type), positions).places;
  if (drag) positions.move(drag, { x: 5000, y: 5000 });
  const next = scene(after, direction, type);
  // `laid` gives it all but what is in view
  let given = positions.seen;
  Object.defineProperty(positions, "seen", {
    get:
      () =>
      (...asked: Parameters<typeof given>) => ({
        ...given(...asked),
        isSeen: (id: string) => seen.includes(id),
      }),
    set: (now: typeof given) => (given = now),
  });
  const last = laid(next, positions).places;
  return (id: string, from = id) => ({
    x: Math.round(last.get(id)!.x - first.get(from)!.x),
    y: Math.round(last.get(id)!.y - first.get(from)!.y),
  });
}
const STAYS = { x: 0, y: 0 };

test.each(
  (["LR", "TB"] as const).flatMap((direction) =>
    (
      [
        [
          "the last child in view",
          FEW,
          ALL,
          ["list", "p1", "p6", "more"],
          "p6",
        ],
        ["the parent, of no child in view", FEW, ALL, ["root", "list"], "list"],
        [
          "the parent, before a row of another one",
          FEW,
          ALL,
          ["list", "z0", "z1"],
          "list",
        ],
        ["another row, of neither", FEW, ALL, ["z0", "z1"], "z1"],
        ["the parent, with nothing in view", FEW, ALL, [], "list"],
        ["a child that is left", ALL, FEW, ["p5", "p6", "p7", "p8"], "p7"],
      ] as const
    ).map(([what, before, after, seen, stays]) => ({
      ...{ direction, what, before, after, seen, stays },
    })),
  ),
)("$direction: $what stays", ({ direction, before, after, seen, stays }) => {
  expect(gone(before, after, seen, direction)(stays)).toEqual(STAYS);
});

const LATE = ALL.slice(20);

test.each(
  (["LR", "TB"] as const).flatMap((direction) =>
    (
      [
        ["come above, the parent", LATE, ALL, ["list", "p20", "p21"], "list"],
        ["go above, the parent", ALL, LATE, ["list", "p20", "p21"], "list"],
        [
          "come above and below, without the parent, a row",
          ALL.slice(20, 30),
          ALL,
          ["p20", "p21", "z0"],
          "p21",
        ],
        [
          "come between, the last before them",
          [...rows("p", 3), ...LATE],
          ALL,
          ["list", "p1", "p2", "p20"],
          "p2",
        ],
      ] as const
    ).map(([what, before, after, seen, stays]) => ({
      ...{ direction, what, before, after, seen, stays },
    })),
  ),
)(
  "$direction: where rows $what stays",
  ({ direction, before, after, seen, stays }) => {
    expect(gone(before, after, seen, direction)(stays)).toEqual(STAYS);
  },
);

test("the parent comes to the rows that were in view, where none of them is left", () => {
  const way = gone(ALL, FEW, ["p50", "p51"], "LR");
  expect(way("list", "p50").y).toBe(0);
  expect(way("list").x).toBe(0);
});

test("a child that was dragged away holds nothing", () => {
  expect(gone(FEW, ALL, ["p1", "p6"], "LR", { drag: "p6" })("p1")).toEqual(
    STAYS,
  );
});

test("in a graph without boxes the parent stays, whatever is in view", () => {
  const way = gone(FEW, ALL, ["p1", "p6"], "LR", { type: "dot" });
  expect(way("list")).toEqual(STAYS);
  expect(way("p6")).not.toEqual(STAYS);
});
