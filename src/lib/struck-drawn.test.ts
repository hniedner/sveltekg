// What is painted for the strokes of a line that does not hold: where along each kind of line, how far from the arrow and
// the nodes, how large, and in which colour. Which line and which place is chosen for them: struck.test.ts
import { afterEach, expect, test, vi } from "vitest";
import { graph } from "../../test/graphs.ts";
import { paintedBy, type Painted } from "../../test/struck-canvas.ts";
import { Box } from "./box/box.ts";
import { TOOLS } from "./box/tools.ts";
import { middleOf } from "./edge-line.ts";
import { Keys, toGraph, type DrawnEdge } from "./graph.ts";
import { runsOf } from "./layout/drawn.ts";
import { cornersOf } from "./layout/line.ts";
import type { Place } from "./layout/place.ts";
import { loopAt } from "./path-one.ts";
import { striking } from "./struck.ts";
import { resolveStyles } from "./style.ts";

afterEach(() => void vi.unstubAllGlobals());

const [WIDTH, HEIGHT] = [1000, 600];
const onScreen = ({ x, y }: Place) => ({ x: WIDTH / 2 + x, y: HEIGHT / 2 - y });
const at = (x: number, y: number) => ({ x, y });

interface Stage {
  /** Where the line ends, in the graph; it begins at 0,0 */
  readonly to?: Place;
  /** The types of the edges between them */
  readonly types?: string[];
  readonly edge?: Partial<DrawnEdge>;
  readonly width?: number;
  readonly share?: number;
  readonly ratio?: number;
  readonly isLoop?: boolean;
}

const mark = "struck" as const;

function stage(given: Stage = {}) {
  const { to = at(300, 400), types = ["no"], share = 1, ratio = 1 } = given;
  const ids = given.isLoop ? "a>a" : "a>b";
  const data = graph("a b", types.map(() => ids).join(" "));
  const typed = {
    ...data,
    edges: data.edges.map((edge, i) => ({ ...edge, type: types[i] })),
  };
  const graphStyle = {
    node: { size: 10 },
    edge: { width: given.width ?? 1 },
    edgeTypes: {
      no: { mark, color: "#ff0000" },
      never: { mark, color: "#0000ff" },
      also: { mark, color: "#ff0000" },
    },
  };
  const styles = resolveStyles(typed, { graphStyle });
  const places = new Map([
    ["a", at(0, 0)],
    ["b", to],
  ]);
  const shown = toGraph(typed, styles, places, new Keys(), {
    runOf: runsOf(typed, {}),
    sight: { ground: "light", share: 1 },
  });
  shown.forEachEdge((key) =>
    shown.mergeEdgeAttributes(key, { struckAt: "target", ...given.edge }),
  );
  const size = { width: WIDTH, height: HEIGHT };
  const screen = paintedBy(striking, {
    ...{ shown, onScreen, share, ratio, size },
  });
  screen.tell(styles);
  screen.draw();
  const [from, end] = [onScreen(at(0, 0)), onScreen(to)];
  return { ...screen, shown, styles, from, end };
}

const mean = (places: readonly Place[]) =>
  at(
    places.reduce((sum, { x }) => sum + x, 0) / places.length,
    places.reduce((sum, { y }) => sum + y, 0) / places.length,
  );
const middle = (strokes: readonly Painted[]) =>
  mean(strokes.flatMap(({ from, to }) => [from, to]));
const apart = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

// How far the middle of each stroke is from the nearest of many places of a line
const offLine = (
  strokes: readonly Painted[],
  line: (share: number) => Place,
) => {
  const places = Array.from({ length: 4001 }, (_, i) => line(i / 4000));
  return strokes.map((stroke) => {
    const centre = middle([stroke]);
    return Math.min(...places.map((place) => apart(place, centre)));
  });
};

test("two slanted strokes cross the line before the head of its arrow, one behind the other", () => {
  const { painted, end } = stage();
  // The line goes 3 to the right for each 4 up; the strokes are 25.15 px from the middle of its target
  const [dx, dy] = [0.6, -0.8];
  const place = (along: number, across: number) => ({
    x: expect.closeTo(end.x + dx * (along - 25.15) - dy * across, 6) as number,
    y: expect.closeTo(end.y + dy * (along - 25.15) + dx * across, 6) as number,
  });
  expect(painted()).toMatchObject([
    { from: place(-7, 7), to: place(0, -7) },
    { from: place(0, 7), to: place(7, -7) },
  ]);
});

// From the middle of the target: 10 px of the node, the head, a gap of 2 px and half of what the strokes take
test.each<[string, Stage, number, number]>([
  ["a thin line", {}, 25.15, 2.3],
  ["a line of 5 px", { width: 5 }, 38.9, 2.3],
  ["a line of 10 px", { width: 10 }, 52.4, 2.3],
  ["half the size", { share: 0.5 }, 12.575, 1.15],
  ["a quarter of the size", { share: 0.25 }, 7.5375, 1],
  ["twice the size, where strokes do not grow", { share: 2 }, 40.15, 2.3],
])(
  "on %s the strokes are clear of the node and of the head",
  (_, given, far, width) => {
    const { painted, end } = stage(given);
    expect(apart(middle(painted()), end)).toBeCloseTo(far, 6);
    expect(painted()[0].width).toBeCloseTo(width, 6);
  },
);

// On a straight line of 500 px
test.each<[string, DrawnEdge["struckAt"], number]>([
  ["its beginning", "source", 479.85],
  ["half way", 0.5, 250],
  ["a share that is in the node at its end", 0.99, 25.15],
  ["a share that is in the node at its beginning", 0.001, 479.85],
])(
  "strokes that are chosen for %s stand there, clear of the nodes",
  (_, struckAt, far) => {
    const { painted, end } = stage({ edge: { struckAt } });
    expect(apart(middle(painted()), end)).toBeCloseTo(far, 6);
  },
);

test.each([
  [6, 3],
  [43, 21.5],
  [47, 25.15],
])(
  "on a line of %i px the strokes are in the middle of it if they do not fit before the head",
  (long, far) => {
    const { painted, end } = stage({ to: at(long, 0) });
    expect(apart(middle(painted()), end)).toBeCloseTo(far, 6);
  },
);

test("on a bent line the strokes stand on the bend", () => {
  const edge = { path: "curved", curvature: 0.5, struckAt: 0.5 } as const;
  const { painted, from, end } = stage({ edge });
  const half = middleOf(from, end, edge, 0.5);
  expect(apart(middle(painted()), half)).toBeLessThan(0.1);
});

/** The place at a share of the way along straight legs */
function alongLegs(corners: readonly Place[], share: number): Place {
  const legs = corners.slice(1).map((b, i) => [corners[i], b] as const);
  let left = share * legs.reduce((sum, [a, b]) => sum + apart(a, b), 0);
  let i = 0;
  while (i < legs.length - 1 && left > apart(...legs[i]))
    left -= apart(...legs[i++]);
  const [a, b] = legs[i];
  const part = Math.min(1, left / apart(a, b));
  return at(a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part);
}

test("on a line that goes round the strokes follow its corners", () => {
  const edge = { path: "round", round: 0.3, struckAt: 0.4 } as const;
  const { painted, from, end } = stage({ to: at(0, -200), edge });
  const line = (share: number) => alongLegs(cornersOf(0.3, from, end), share);
  expect(apart(middle(painted()), line(0.4))).toBeLessThan(0.1);
  for (const off of offLine(painted(), line)) expect(off).toBeLessThan(0.1);
});

// Along ranks a line keeps a little aside, and comes to each of its nodes over the last twelfth of its way (path-one.ts)
const RANKS = {
  from: 0.3,
  to: 0.7,
  along: "x",
  aside: 0.15,
  apart: 0,
} as const;
const eased = (share: number) => {
  const t = Math.min(1, share / 0.08);
  return t * t * (3 - 2 * t);
};

test.each<[string, DrawnEdge["struckAt"]]>([
  ["before the head", "target"],
  ["at the beginning", "source"],
  ["near the beginning", 0.04],
  ["near the end", 0.955],
  ["half way", 0.5],
])(
  "along the ranks the strokes %s are on the line as it is drawn",
  (_, struckAt) => {
    const edge = { path: "ranks", ranks: RANKS, struckAt } as const;
    const { painted, from, end } = stage({ to: at(600, 100), edge });
    const line = (share: number) => {
      const ranks = { ...RANKS, aside: 0 };
      const { x, y } = middleOf(from, end, { path: "ranks", ranks }, share);
      const aside = RANKS.aside * eased(share) * eased(1 - share);
      return at(x, y - aside * Math.abs(end.x - from.x));
    };
    for (const off of offLine(painted(), line)) expect(off).toBeLessThan(0.6);
    if (typeof struckAt === "number")
      expect(apart(middle(painted()), line(struckAt))).toBeLessThan(0.6);
  },
);

test("a line from a node to itself has its strokes on the loop", () => {
  const { painted, shown, from } = stage({ isLoop: true });
  const tip = (shown.getEdgeAttributes("0").loopRadius! / 2) * 10;
  const loop = (t: number) =>
    at(from.x + tip * loopAt(t, "x"), from.y - tip * loopAt(t, "y"));
  for (const off of offLine(painted(), loop)) expect(off).toBeLessThan(1);
  const centre = middle(painted());
  expect(apart(centre, from)).toBeGreaterThan(10);
  expect([centre.x > from.x, centre.y < from.y]).toEqual([true, true]);
});

// The head goes by the longer half of the box, 44 px, from whichever side the line comes; what the strokes need beside it
// or beside the box is 10.15 px on a thin line
test.each<
  [string, Place, number, { width: number; head: number; room: number }]
>([
  ["its side", at(500, 0), 44, { width: 1, head: 5, room: 10.15 }],
  ["its top", at(0, 500), 21, { width: 1, head: 5, room: 10.15 }],
  ["its side, wide", at(500, 0), 44, { width: 10, head: 50, room: 11.15 }],
  ["its top, wide", at(0, 500), 21, { width: 10, head: 50, room: 11.15 }],
])(
  "the strokes of a line that comes to a box from %s are clear of it and of the head of the arrow",
  (_, to, half, { width, head, room }) => {
    const lines = { lines: ["abcdef", "gh"], isCut: false };
    const long = (text: string) => 10 * text.length;
    const box = new Box(TOOLS, lines, undefined, long, 12);
    const { shown, draw, painted, from, end } = stage({ to, width });
    shown.forEachNode((key) =>
      shown.mergeNodeAttributes(key, { box, size: 44 }),
    );
    draw();
    expect(apart(middle(painted()), end)).toBeCloseTo(half + head + room, 6);
    shown.forEachEdge((key) =>
      shown.mergeEdgeAttributes(key, { struckAt: "source" }),
    );
    draw();
    expect(apart(middle(painted()), from)).toBeCloseTo(half + room, 6);
  },
);

test.each([
  [
    ["no", "never"],
    ["#ff0000", "#ff0000", "#0000ff", "#0000ff"],
  ],
  [
    ["no", "also"],
    ["#ff0000", "#ff0000", "#ff0000", "#ff0000"],
  ],
])(
  "each line of the types %j has its strokes once, in its colour",
  (types, colours) => {
    const { painted } = stage({ types });
    expect(painted().map(({ colour }) => colour)).toEqual(colours);
  },
);

test("on a screen with two pixels to one the strokes are where they are on the page", () => {
  const { painted, end } = stage({ ratio: 2 });
  expect(apart(middle(painted()), end)).toBeCloseTo(25.15, 6);
});

test("the strokes have one canvas of their own, which takes no pointer and is not read out", () => {
  const { tell, styles, canvases } = stage();
  tell(styles);
  expect(canvases).toHaveLength(1);
  expect(canvases[0].style.pointerEvents).toBe("none");
  expect(canvases[0].getAttribute("aria-hidden")).toBe("true");
});

test("when the browser takes the drawing away the strokes go with it", () => {
  const { painted, lose } = stage();
  expect(painted()).toHaveLength(2);
  lose();
  expect(painted()).toEqual([]);
});

test("each box is asked about the line from its own middle", () => {
  const { shown, draw, painted, end } = stage({ to: at(500, 0) });
  // Each box answers only of a way that begins where it stands
  shown.forEachNode((key, node) => {
    const middle = onScreen(node);
    const covered = ([first]: readonly Place[]) =>
      apart(first, middle) < 1 ? 44 : 0;
    shown.setNodeAttribute(key, "box", { covered } as never);
  });
  draw();
  expect(apart(middle(painted()), end)).toBeCloseTo(59.15, 6);
});
