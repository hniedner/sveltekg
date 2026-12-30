// Which names room is made for, what a label that is singled out may take, and when the work is done in parts.
import { expect, test, vi } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import type { NameRoom } from "./layout/drawn.ts";
import type { Naming } from "./layout/naming.ts";
import { choose, endsOf, NOTHING, type Parts } from "./names/choice.ts";
import { Chooser } from "./names/chooser.ts";
import { finished } from "./names/parts.ts";
import type { Text } from "./names/spots.ts";
import { resolveStyles } from "./style.ts";
import { graph } from "../../test/graphs.ts";

const TEXT: Text = {
  width: (text) => 7 * text.length,
  height: 16,
  cut: (text) => text,
  most: 200,
};

const ids = (count: number) => Array.from({ length: count }, (_, i) => `n${i}`);

type Spot = { x: number; y: number };

// In rows, far apart
const inRows = (i: number): Spot => ({
  x: 300 * (i % 20),
  y: 100 * Math.floor(i / 20),
});

function partsOf(
  count: number,
  covers: Parts["covers"] = () => [],
  placeOf = inRows,
) {
  const data = graph(ids(count).join(" "));
  const places = new Map(ids(count).map((id, i) => [id, placeOf(i)]));
  const keys = new Keys();
  const drawn = toGraph(data, resolveStyles(data, {}), places, keys, {
    runOf: () => ({}),
    sight: { ground: "light", share: 1 },
  });
  const parts: Parts = {
    sigma: {
      getGraph: () => drawn,
      getDimensions: () => ({ width: 800, height: 600 }),
      getCamera: () => ({ ratio: 1 }),
    },
    share: () => 1,
    letters: () => 1,
    middle: () => ({ x: 0, y: 0 }),
    covers,
  };
  return {
    parts,
    key: (id: string) => drawn.findNode((_, { node }) => node.id === id)!,
  };
}

const namingOf = (count: number, rooms?: Map<string, NameRoom>): Naming => ({
  order: ids(count),
  ranks: new Map(),
  parents: new Map(),
  rooms,
});

const room = (only: boolean): NameRoom => ({
  side: "right",
  lines: 1,
  width: 100,
  only,
});
const roomFor = (count: number, only = false) =>
  new Map(ids(count).map((id) => [id, room(only)]));

function chooserOf(count: number, naming: Naming) {
  const chooser = new Chooser(partsOf(count).parts, () => TEXT);
  chooser.moved({ arrived: true, naming });
  return chooser;
}

test.each([
  ["a graph of 100 nodes", 100, undefined, true],
  ["one of 250 whose layout has left room", 250, roomFor(250), true],
  ["one of 250 whose layout has left no room", 250, undefined, false],
])("room is made for names in %s: %s", (_, count, rooms, isMade) => {
  const ends = chooserOf(count, namingOf(count, rooms)).ends(1);
  expect(ends.length > 0).toBe(isMade);
});

test.each([
  // There names that must be there are given room once more
  ["in one column", true],
  ["where the layout has left it", false],
])(
  "the graph is read once for the room and the names of a picture %s, and again once something has changed",
  (_, only) => {
    const { parts } = partsOf(100);
    const drawn = parts.sigma.getGraph();
    const read = vi.spyOn(drawn, "forEachEdge");
    const chooser = new Chooser(parts, () => TEXT);
    const picture = () => {
      chooser.ends(1);
      chooser.ends(1, true);
      chooser.refresh(1, true);
      const times = read.mock.calls.length;
      read.mockClear();
      return times;
    };
    chooser.moved({ arrived: true, naming: namingOf(100, roomFor(100, only)) });
    expect(picture()).toBe(1);
    expect(picture()).toBe(1);
    chooser.ends(1);
    chooser.stale();
    chooser.refresh(1, true);
    expect(read).toHaveBeenCalledTimes(2);
  },
);

test("a graph that was read for one picture is read again for the next, where names that stand by now keep their places", () => {
  const { parts } = partsOf(100);
  const read = vi.spyOn(parts.sigma.getGraph(), "forEachEdge");
  const chooser = new Chooser(parts, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(100) });
  const times = (act: () => void) => {
    read.mockClear();
    act();
    return read.mock.calls.length;
  };
  chooser.ends(1);
  chooser.refresh(1, true);
  // In another window
  expect(times(() => chooser.refresh(2, true))).toBe(1);
  // Nor is it what a glimpse has read that is there again after it
  const back = chooser.keep();
  chooser.ends(4);
  back();
  expect(times(() => chooser.refresh(4, true))).toBe(1);
});

test("names are chosen anew once the view of the whole graph has no edges for them any more, and once it has them again", () => {
  const { parts, key } = partsOf(40);
  let middle: Spot | undefined = { x: 0, y: 0 };
  const chooser = new Chooser({ ...parts, middle: () => middle }, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(40) });
  // Far beyond the edges
  const isShown = () => {
    chooser.refresh(1, true);
    return chooser.placed.get(key("n19"))!.spot.from <= 1;
  };
  expect(isShown()).toBe(false);
  const back = chooser.keep();
  middle = undefined;
  expect(isShown()).toBe(true);
  // As after a picture: there is nothing to choose anew then
  middle = { x: 0, y: 0 };
  back();
  expect(chooser.isStale).toBe(false);
  const read = vi.spyOn(parts.sigma.getGraph(), "forEachEdge");
  expect(isShown()).toBe(false);
  expect(read).not.toHaveBeenCalled();
});

test("shown whole, a graph has the names that it has without a view elsewhere before", () => {
  // Three columns at the right edge, where names stand left; without that edge they stand right
  const { parts, key } = partsOf(
    60,
    () => [],
    (i) => ({ x: 385 - 80 * (i % 3), y: 280 - 18 * Math.floor(i / 3) }),
  );
  const wide = { ...TEXT, width: (text: string) => 14 * text.length };
  const chosen = (
    before: (chooser: Chooser, isElsewhere: () => void) => void,
  ) => {
    let middle: Spot | undefined = { x: 0, y: 0 };
    const chooser = new Chooser({ ...parts, middle: () => middle }, () => wide);
    chooser.moved({ arrived: true, naming: namingOf(60) });
    before(chooser, () => (middle = undefined));
    middle = { x: 0, y: 0 };
    chooser.ends(1);
    chooser.refresh(1, true);
    return ids(60).map((id) => chooser.placed.get(key(id))!.spot.side);
  };
  const plain = chosen(() => undefined);
  expect(plain).toContain("left");
  const again = chosen((chooser, isElsewhere) => {
    isElsewhere();
    chooser.refresh(1, true);
    expect(chooser.placed.get(key("n0"))!.spot.side).toBe("right");
  });
  expect(again).toEqual(plain);
});

test("a choice that is on its way is begun anew once the edges count no more", () => {
  const { parts, key } = partsOf(200);
  let middle: Spot | undefined = { x: 0, y: 0 };
  const chooser = new Chooser({ ...parts, middle: () => middle }, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(200) });
  chooser.refresh(1, true);
  chooser.changed();
  chooser.refresh(1);
  expect(chooser.go(0)).toBe(false);
  middle = undefined;
  chooser.refresh(1, true);
  // Far beyond the edges
  expect(chooser.placed.get(key("n19"))!.spot.from).toBeLessThanOrEqual(1);
});

test("made again, room is only for names that must be there, where all stand in one column", () => {
  const column = chooserOf(5, namingOf(5, roomFor(5, true)));
  // None of them is marked
  expect(column.ends(1, true)).toEqual([]);
  expect(column.ends(1)).toHaveLength(5);
  // The first of them is, where the second hangs on it
  const parents = new Map([["n1", "n0"]]);
  const spread = chooserOf(5, { ...namingOf(5), parents });
  expect(spread.ends(1, true)).toEqual([]);
  const rooted = chooserOf(5, { ...namingOf(5, roomFor(5, true)), parents });
  expect(rooted.ends(1, true).map(({ x, y }) => [x, y])).toEqual([[0, 0]]);
});

test("while the nodes are on their way no room is made, and no label has free ground", () => {
  // So many that their names are chosen in parts
  const { parts, key } = partsOf(400);
  const chooser = new Chooser(parts, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(400) });
  chooser.refresh(1, true);
  expect(chooser.freeFor(key("n0"), "Name")).not.toEqual([]);
  chooser.moved({ arrived: false });
  expect(chooser.ends(1)).toEqual([]);
  expect(chooser.freeFor(key("n0"), "Name")).toEqual([]);
  // Nothing is left to do until they are there
  expect(chooser.refresh(1)).toBe(true);
});

test.each([
  ["a small graph at once", 100, true],
  ["a large graph in parts", 400, false],
])("names of another graph are chosen: %s", (_, count, atOnce) => {
  const chooser = chooserOf(count, namingOf(count));
  chooser.refresh(1, true);
  chooser.moved({ arrived: true });
  expect(chooser.refresh(1)).toBe(atOnce);
});

function choiceFor(letters: number) {
  const { parts, key } = partsOf(3);
  const choice = finished(
    choose(
      { ...parts, letters: () => letters },
      TEXT,
      namingOf(3),
      1,
      { shows: () => true },
      NOTHING,
    ),
  );
  return { choice, key };
}

test.each([1, 0.5])(
  "a label that is singled out takes the room that it has at full size, where letters are %s of theirs",
  (letters) => {
    const { choice, key } = choiceFor(1);
    const [spot] = choice.freeFor(key("n0"), "a longer label", 1, letters);
    expect(spot.w).toBeCloseTo((7 * 14) / letters);
    expect(spot.h).toBeCloseTo(16 / letters);
  },
);

test("a node that the names know nothing of has no free ground for a label", () => {
  const { choice } = choiceFor(1);
  const ask = () => choice.freeFor("no such node", "Name", 1, 1);
  expect(ask).not.toThrow();
  expect(ask()).toEqual([]);
});

test("names reach as far from their node as their box, as large as their letters", () => {
  // Right of and over its node: its middle 22 to the right and 10 up
  const spot = {
    ...{ x0: 20, y0: 8, x1: 4, y1: 4, w: 40, h: 16, from: 1, ground: false },
    ...{ lines: ["Name"], side: "right up" as const },
  };
  const placed = new Map([["a", { x: 3, y: 5, label: "Name", spot }]]);
  const [end] = endsOf({ ...NOTHING, placed, share: 0.5, letters: 2 });
  expect(end).toEqual({
    ...{ x: 3, y: 5, from: 0 },
    ...{ right: 84, left: -4, up: 36, down: -4 },
  });
});

test("names are chosen anew once something else lies over the view", () => {
  const covers: { x: number; y: number; width: number; height: number }[] = [];
  const { parts, key } = partsOf(1, () => [...covers]);
  const chooser = new Chooser(parts, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(1) });
  const sideOf = () => {
    chooser.refresh(1, true);
    return chooser.placed.get(key("n0"))!.spot.side;
  };
  expect(sideOf()).toBe("right");
  // Over all that is right of the node, which is in the middle of a view of 800 by 600
  covers.push({ x: 410, y: 0, width: 390, height: 600 });
  chooser.stale();
  expect(sideOf()).toBe("left");
});

// One node with eight others round it, each so far in the graph
const ring = (i: number): Spot => {
  const turn = (i * Math.PI) / 4;
  return i
    ? { x: 100 * Math.cos(turn), y: 100 * Math.sin(turn) }
    : { x: 0, y: 0 };
};

test("where letters are smaller, a label has room as in a view that much closer", () => {
  const { parts, key } = partsOf(9, () => [], ring);
  const chooser = new Chooser({ ...parts, letters: () => 0.5 }, () => TEXT);
  chooser.moved({ arrived: true, naming: namingOf(9) });
  chooser.refresh(0.75, true);
  // The others are 75 pixels off: for letters of half their size that is the room that full ones have at 150
  expect(chooser.freeFor(key("n0"), "a longer label")).not.toEqual([]);
});

test("names are chosen also where no layout says anything of them", () => {
  const { parts, key } = partsOf(3);
  const chooser = new Chooser(parts, () => TEXT);
  chooser.moved({ arrived: true });
  expect(() => chooser.refresh(1, true)).not.toThrow();
  expect(chooser.placed.get(key("n0"))?.spot.lines).toEqual(["n0"]);
});
