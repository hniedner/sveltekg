// How a name is broken into lines: on one, on two, as a layout's room has it, or all of it for a node that is singled out.
import { expect, test } from "vitest";
import { shorten } from "../label-text.ts";
import type { NameRoom } from "../layout/drawn.ts";
import { blockIn, blocksOf, foldOf, isCut, saidBy, wholeOf } from "./spots.js";

// A letter is six pixels wide, and a line at most as wide as said
const textOf = (most = 200) => {
  const width = (of: string) => 6 * of.length;
  const cut = (of: string, to: number) => shorten(of, width, to);
  return { width, height: 16, cut, most };
};
const TEXT = textOf();

const WORD = "amber ";
// So many words of five letters and the space after them
const words = (count: number) => WORD.repeat(count).trim();

const ways = (label: string, text = TEXT) =>
  blocksOf(label, text).map(({ lines }) => lines.length);

test.each([
  ["a short name has one way, on one line", words(2), [1]],
  ["a longer one also a way on two lines", words(5), [1, 2]],
  ["one wider than a line may be is on two", words(8), [2]],
])("%s", (_, label, lines) => {
  expect(ways(label)).toEqual(lines);
  for (const { w } of blocksOf(label, TEXT))
    expect(w).toBeLessThanOrEqual(TEXT.most);
});

// From short to too long for two lines, and lines that may be narrow or wide
test("two lines are offered beside one only where clearly narrower, and hold the whole name", () => {
  for (const most of [90, 130, 200, 320])
    for (let count = 1; count <= 14; count += 1) {
      const label = words(count);
      const all = blocksOf(label, textOf(most));
      expect(all.length).toBeGreaterThan(0);
      const [first, second] = all;
      if (second) expect(second.w).toBeLessThan(0.9 * first.w);
      for (const { lines, w } of all) {
        expect(lines.length).toBeLessThanOrEqual(2);
        // A little wider than one line may be, rather than cut
        expect(w).toBeLessThanOrEqual(1.4 * most);
        if (!lines.at(-1)!.endsWith("…")) expect(lines.join(" ")).toBe(label);
      }
    }
});

test("a name somewhat too long for two lines takes them a little wider rather than be cut, but not if far too long", () => {
  // Two lines of 17 letters where 16 fit, and two of 29
  expect(blocksOf(words(6), textOf(96))[0].lines).toEqual([words(3), words(3)]);
  expect(blocksOf(words(10), textOf(96))[0].lines.at(-1)).toMatch(/…$/);
});

test.each([
  // The first line holds as many words as fit, and the last is cut
  [
    "amber amber amber amber amber amber amber",
    80,
    ["amber amber", "amber amber …"],
  ],
  // One word that is wider than a line: there is nothing to put on the first
  ["amberamberamberamber amber", 60, ["amberambe…"]],
  // A first word that just fits has its line
  ["amberambe amber amber amber", 54, ["amberambe", "amber am…"]],
  ["amberamberamberamber", 60, ["amberambe…"]],
])("too long for two lines: %s within %i px", (label, most, lines) => {
  const [block] = blocksOf(label, textOf(most));
  expect(block.lines).toEqual(lines);
});

test.each([
  // As few lines as hold all of it in the room
  [1, 100, ["amber amber"]],
  [2, 100, ["amber amber"]],
  [2, 40, ["amber", "amber"]],
  [3, 40, ["amber", "amber"]],
  // Cut only where the room is too narrow for as many lines as it has
  [1, 40, ["amber…"]],
])(
  "in a room of %i lines of %i px a name of two words is written on as few as hold it",
  (lines, width, written) => {
    const room = {
      side: "right",
      lines: lines as NameRoom["lines"],
      width,
    } as const;
    expect(blockIn(words(2), room, TEXT).lines).toEqual(written);
  },
);

test("a name that needs three lines of its room has them", () => {
  const room = { side: "right", lines: 3, width: 40 } as const;
  expect(blockIn(words(3), room, TEXT).lines).toHaveLength(3);
});

test.each([
  ["amber amber amber", 66, ["amber amber", "amber"]],
  // A space at the end of a line takes no room
  ["amber amber", 66, ["amber amber"]],
  ["amber amber ", 66, ["amber amber"]],
  // A word wider than a line has one to itself, first too, and no line is empty
  ["amberamberamber amber", 30, ["amberamberamber", "amber"]],
  ["amber/amberamberamber", 36, ["amber/", "amberamberamber"]],
])(
  "all of %s is written within %i px, but for a word that is wider",
  (label, most, lines) => {
    expect(wholeOf(label, textOf(most)).lines).toEqual(lines);
  },
);

test.each([
  ["amber… kettle", ["amber…", "kettle"], false],
  ["amber… kettle", ["amber… ket…"], true],
  ["amber kettle", ["amber", "kettle"], false],
  // As it is, though it ends like one that is cut
  ["amber kettle…", ["amber", "kettle…"], false],
  ["amber kettle", [], true],
])("is %s cut where it is written %j", (label, lines, cut) => {
  expect(isCut(label, lines)).toBe(cut);
});

test.each([
  [["amber", "ket…"], "amberket"],
  [["amber… ket", "tle"], "amber…kettle"],
])("what is read of %j is %s", (lines, said) => {
  expect(saidBy(lines)).toBe(said);
});

// A long word and a very short one: on two lines it would be nearly as wide
const LOPSIDED = `${"amber".repeat(6)} ab`;

test.each([200, 198])(
  "a long name that two lines would hardly narrow stays on one, where lines may be %i px",
  (most) => {
    expect(ways(LOPSIDED, textOf(most))).toEqual([1]);
  },
);

test("in a room of two lines a name is written with its lines as even as may be", () => {
  const room = { side: "right", lines: 2, width: 90 } as const;
  expect(blockIn("amberamber ab ab", room, TEXT).lines).toEqual([
    "amberamber",
    "ab ab",
  ]);
});

test("a name of nothing has no lines", () => {
  expect(foldOf("", TEXT, 1)).toBeUndefined();
});

// What was measured before may come back a trifle smaller
test.each([0, 1e-9])(
  "a name just as wide as its room, but for %f, is written on one line there",
  (less) => {
    const width = TEXT.width(words(2)) - less;
    const room = { side: "right", lines: 1, width } as const;
    expect(blockIn(words(2), room, TEXT).lines).toEqual([words(2)]);
  },
);

test("a name just as wide as the widest line there may be is offered on one line", () => {
  const label = words(8);
  const [first] = blocksOf(label, textOf(TEXT.width(label)));
  expect(first.lines).toEqual([label]);
});

test("spaces side by side are one place to break, so that no line of a name is empty", () => {
  expect(foldOf("amber   kettle", TEXT, 2)).toEqual(["amber", "kettle"]);
  expect(foldOf("amber   kettle", TEXT, 3)).toBeUndefined();
});

test("a name of a long word and a short one, longer than a short name, can be written on two lines", () => {
  expect(ways(`${"amber".repeat(3)} ab`)).toEqual([1, 2]);
});
