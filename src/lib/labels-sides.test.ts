// On which side of its node a label stands: where no edge of the node runs through it. The canvas records what it is
// told (test/label-stage.ts); that a browser's pixels show the same is for site/browser/label-sides.spec.ts.
//
// A label begins 4 px from its node, whose radius is 10 px here, and a line is 19.2 px high. So an edge runs through the
// label at the right if it rises or falls by less than 9.6 px on the first 14, and through the one below or above, which
// is as wide as its text, if it is less than half of that beside the node after 14 px down or up.
import { expect, test } from "vitest";
import { standing, star, ZOOMS, type Way } from "../../test/label-sides.ts";
import { FAR, SIZE, stage, withFonts } from "../../test/label-stage.ts";

withFonts();

const RIGHT: Way = [300, 0];
const UP: Way = [0, 300];
const DOWN: Way = [0, -300];
const LEFT: Way = [-300, 0];

const shown = (...ways: Way[]) => {
  const { data, places } = star(ways);
  return stage(data, places);
};

// "Label hub" is 72 px wide, "hub" 24
const WIDE = "Label hub";
const SIDES: [string, string, Way[], string][] = [
  ["no edge", WIDE, [], "right"],
  ["edges up, down and to the left", WIDE, [UP, DOWN, LEFT], "right"],
  ["an edge to the right", WIDE, [RIGHT], "below"],
  ["one that rises a little", WIDE, [[300, 60]], "below"],
  ["one that just meets the line's corner", WIDE, [[100, 60]], "below"],
  ["one that just passes over the line", WIDE, [[100, 80]], "right"],
  ["one that just passes under the line", WIDE, [[100, -80]], "right"],
  ["one that falls past the end of the text", WIDE, [[300, -100]], "below"],
  ["one through the right and below", WIDE, [[300, -130]], "above"],
  ["the same with a shorter text", "hub", [[300, -130]], "below"],
  ["edges to the right and down", WIDE, [RIGHT, DOWN], "above"],
  ["to the right and down to the left", WIDE, [RIGHT, [-150, -300]], "above"],
  ["to the right and up", WIDE, [RIGHT, UP], "below"],
  ["all three sides", WIDE, [RIGHT, UP, DOWN], "right, on a ground"],
];
test.each(
  SIDES.flatMap(([name, label, ways, side]) =>
    [false, true].map(
      (isIncoming) =>
        [
          `${name}, ${isIncoming ? "incoming" : "outgoing"}`,
          label,
          ways,
          isIncoming,
          side,
        ] as const,
    ),
  ),
)(
  "a label at rest stands where no edge of its node runs through it: %s",
  (_, label, ways, isIncoming, side) => {
    const { data, places } = star(ways, isIncoming, label);
    expect(standing(stage(data, places))).toBe(side);
  },
);

test.each([
  ["a larger node begins its label below it", RIGHT, "below"],
  // It has risen by 7 px where the label of the usual node begins, and by 22 where that of this one does
  ["an edge is past the label of a larger node", [300, 150], "right"],
] as const)("the size of the node counts: %s", (_, way, side) => {
  const { data, places } = star([way]);
  const on = stage(data, places, 0, 40);
  expect(standing(on, "hub", 40)).toBe(side);
});

test.each([
  ["a loop alone", [["hub", "hub"]], "right"],
  [
    "a loop and an edge to the right",
    [
      ["hub", "hub"],
      ["hub", "n0"],
    ],
    "below",
  ],
  ["an edge to a node on the same place", [["hub", "n1"]], "right"],
  [
    "one to the same place and one to the right",
    [
      ["hub", "n1"],
      ["n0", "hub"],
    ],
    "below",
  ],
] as const)("what has no direction is not counted: %s", (_, pairs, side) => {
  const { data, places } = star([RIGHT, [0, 0]]);
  const edges = pairs.map(([source, target]) => ({ source, target }));
  expect(standing(stage({ ...data, edges }, places))).toBe(side);
});

test.each([
  ["with room", 0],
  ["in a crowd, whose nodes are drawn smaller from afar", 3],
])(
  "a label never changes sides while the view zooms and moves: %s",
  (_, full) => {
    // A short edge: from afar it ends before the label would begin
    const { data, places } = star([[20, 0]]);
    const on = stage(data, places, full);
    const sides = ZOOMS.map((zoom, i) => {
      on.zoomTo(zoom);
      on.pan(i % 2 ? 40 : -40, i % 3);
      return standing(on);
    });
    expect([...new Set(sides)]).toEqual(["below"]);
  },
);

test("the side is found anew when the labels are chosen anew, and not before", () => {
  const on = shown(RIGHT);
  const sides = [standing(on)];
  const then = (what: () => void) => {
    what();
    sides.push(standing(on));
  };
  // Dropped elsewhere
  then(() => on.move("n0", { x: 0, y: 300 }));
  then(() => on.it.changed());
  // On its way back, and there
  on.it.moved({ arrived: false });
  then(() => on.move("n0", { x: 300, y: 0 }));
  then(() => on.it.arrive(true));
  expect(sides).toEqual(["below", "below", "right", "right", "below"]);
});

test("the side is found anew when edges come and go", () => {
  const { data, places } = star([RIGHT, DOWN]);
  const on = stage({ ...data, edges: [] }, places);
  const sides = [0, 1, 2, 1, 0].map((count) => {
    on.show({ ...data, edges: data.edges.slice(0, count) });
    return standing(on);
  });
  expect(sides).toEqual(["right", "below", "above", "below", "right"]);
});

test("after a picture of another size the sides are those from before it", () => {
  const on = shown(RIGHT);
  const sides = [standing(on)];
  on.move("n0", { x: 0, y: 300 });
  const back = on.it.keep();
  on.enlarge(2);
  sides.push(standing(on));
  on.enlarge(1 / 2);
  back();
  sides.push(standing(on));
  expect(sides).toEqual(["below", "right", "below"]);
});

const SINGLED = ["isHovered", "selected", "spotlit", "current"] as const;
test.each(SINGLED)(
  "a label that is singled out stands on its side, on a ground: %s",
  (how) => {
    const sides = [[RIGHT], [RIGHT, DOWN], [RIGHT, UP, DOWN], [UP]].map(
      (ways) => {
        const on = shown(...ways);
        if (how === "current") on.current("hub");
        else on.mark("hub", how);
        return standing(on);
      },
    );
    expect(sides).toEqual(
      ["below", "above", "right", "right"].map((it) => `${it}, on a ground`),
    );
  },
);

test("a label that has no room at rest has its side too when its node is hovered", () => {
  const { data, places } = star([RIGHT]);
  // Two nodes on one place, of which the one with more edges has its label at every zoom
  const edges = [...data.edges, { source: "twin", target: "n0" }];
  const nodes = [...data.nodes, { id: "twin", label: "twin" }];
  const on = stage(
    { nodes, edges: [...edges, { source: "hub", target: "n0" }] },
    new Map([...places, ["twin", { x: 0, y: 0 }]]),
  );
  expect(on.texts()).toEqual(["hub"]);
  on.mark("twin", "isHovered");
  expect(on.texts()).toEqual(["hub", "twin"]);
  expect(standing(on, "twin")).toBe("below, on a ground");
});

test("a long label stands on the same side whole as it does cut", () => {
  // 14 px down the edge is 150 px beside the node: past the 200 px that are written at rest, not past all 400
  const long = "A label of fifty characters, which is far too long";
  const { data, places } = star([[300, -28]], false, long);
  const on = stage(data, places);
  expect(on.texts()[0]).toMatch(/…$/);
  expect(standing(on)).toBe("below");
  on.mark("hub", "isHovered");
  expect(on.texts()).toEqual([long]);
  expect(standing(on)).toBe("below, on a ground");
});

test.each([
  ["at the right", [UP], SIZE + 4 + 24],
  ["below", [RIGHT], 12],
  ["above", [RIGHT, DOWN], 12],
  ["at the right on a ground", [RIGHT, UP, DOWN], SIZE + 4 + 24],
] as const)(
  "the room a label is said to take ends where it does: %s",
  (_, ways, reach) => {
    const on = shown(...ways);
    const [end] = on.it.ends(FAR).filter(({ from }) => from <= FAR);
    expect(end.reach).toBeCloseTo(reach, 6);
  },
);

// The view is 800 by 1600 px. The node is out of it, by less than its label reaches back
test.each([
  ["below a node over the top", [RIGHT], 400, -20, 1],
  ["below a node beyond the right edge", [RIGHT], 805, 800, 1],
  ["below a node beyond the left edge", [RIGHT], -5, 800, 1],
  ["above a node under the bottom", [RIGHT, DOWN], 400, 1620, 1],
  ["below a node far under the bottom", [RIGHT], 400, 1700, 0],
  ["above a node far over the top", [RIGHT, DOWN], 400, -100, 0],
] as const)(
  "a label is written where any of it is in view, and only there: %s",
  (_, ways, x, y, times) => {
    const on = shown(...ways);
    const { x: fromX, y: fromY } = on.spot("hub");
    on.pan(x - fromX, y - fromY);
    expect(on.texts()).toHaveLength(times);
  },
);
