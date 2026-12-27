// findNodes on its own, for an application with a search field of its own.
import { expect, test, vi } from "vitest";
import { findNodes, type GraphNode } from "./index.ts";

const node = (label: string, id = `#${label}`): GraphNode => ({ id, label });
const found = (nodes: readonly GraphNode[], query: string, limit?: number) =>
  findNodes(nodes, query, limit).matches.map(({ label }) => label);

test("a label that starts with the query comes first, then a word that does, then the label, then the id alone; within one, the data's order", () => {
  const nodes = [
    node("Kidney", "art-7"),
    node("Quartz"),
    node("Heart artery"),
    node("Artery"),
    node("Lung", "part-2"),
    node("Wart"),
    node("Big art"),
    node("Art"),
    node("Liver"),
  ];
  const before = [...nodes];
  expect(found(nodes, "art")).toEqual([
    // starts with it
    "Artery",
    "Art",
    // a word does, though the first place in "Heart artery" is within a word
    "Heart artery",
    "Big art",
    // contains it
    "Quartz",
    "Wart",
    // only the id does
    "Kidney",
    "Lung",
  ]);
  // The application's array stays as it was
  expect(nodes).toEqual(before);
});

test("up to thirty marks of a letter count in scripts whose marks are letters", () => {
  // Two vowel signs of Devanagari on one letter, and as many as nobody writes
  const [short, long] = [
    "\u0915\u0941\u0902",
    `\u0915${"\u0941".repeat(40)}\u0915`,
  ];
  const nodes = [node(short), node(long)];
  expect(found(nodes, "\u0941\u0902")).toEqual([short]);
  expect(found(nodes, "\u0941".repeat(30))).toEqual([long]);
  expect(found(nodes, `\u0915${"\u0941".repeat(30)}\u0915`)).toEqual([long]);
});

test("characters that nobody sees do not count, in a label, an id or the query", () => {
  // A soft hyphen, a zero-width space and a mark for the direction, as in text copied from a page
  const nodes = [
    node("Cardio\u00advascular"),
    node("\u200eHeart\u200b valve", "ab\u00adc-1"),
  ];
  expect(found(nodes, "cardiovascular")).toEqual(["Cardio\u00advascular"]);
  expect(found(nodes, "h\u00adeart va")).toEqual(["\u200eHeart\u200b valve"]);
  expect(found(nodes, "abc")).toEqual(["\u200eHeart\u200b valve"]);
  expect(found(nodes, "\u200b\u00ad")).toEqual([]);
  // Nor does a space under an accent, which would be in all of several words
  expect(found(nodes, "\u0301 \u0301")).toEqual([]);
  expect(found([node("a \u0301 b")], "a b")).toHaveLength(1);
});

test("a label that begins with a character that nobody sees starts with what one sees", () => {
  const nodes = [node("Big art"), node("\u200bArtery")];
  expect(found(nodes, "art")).toEqual(["\u200bArtery", "Big art"]);
});

test("a query of several words matches from a later word on, ahead of one within a word", () => {
  const nodes = [node("Bright atrium"), node("Heart right atrium")];
  expect(found(nodes, "right atr")).toEqual([
    "Heart right atrium",
    "Bright atrium",
  ]);
});

test.each([
  ["without the accent", "Ödem", "odem"],
  ["with an accent the label has not", "Odem", "ödem"],
  ["a decomposed label", "O\u0308dem", "\u00f6dem"],
  ["a decomposed query", "\u00d6dem", "o\u0308dem"],
  ["a later accent", "Syndrome de Sjögren", "sjogren"],
  ["letters with a stroke", "Łódź, Smørrebrød, Đà", "lodz, smorrebrod, da"],
  ["more letters with a stroke", "Ħamrun, Ŧávži", "hamrun, tavzi"],
  ["a sharp s, typed as two", "Straße", "STRASSE"],
  ["a capital sharp s", "STRAẞE", "straße"],
  ["Greek capitals", "Καρδιά", "ΚΑΡΔΙΑ"],
  ["Cyrillic", "Сердце", "сЕРД"],
  ["a Greek sigma within a word, typed in capitals", "Οδοσήμανση", "ΟΔΟΣ"],
  ["a Greek final sigma, typed as the other one", "ΟΔΟΣ", "οδοσ"],
])("case and accents do not matter: %s", (_, label, query) => {
  const nodes = [node("Liver", "x"), node(label, "y")];
  expect(findNodes(nodes, query).matches).toEqual([nodes[1]]);
});

test("the id is matched without regard to case too, and white space around the query does not count", () => {
  const nodes = [node("Liver", "UB:0002107"), node("Heart", "h")];
  expect(found(nodes, " \t ub:00021 \n")).toEqual(["Liver"]);
  expect(found(nodes, "  HEART ")).toEqual(["Heart"]);
});

test.each([
  ["nothing", ""],
  ["white space", "  \n "],
  ["an accent alone", "\u0301"],
])("a query of %s finds nothing", (_, query) => {
  expect(findNodes([node("Heart"), node("Liver")], query)).toEqual({
    matches: [],
    total: 0,
  });
});

test.each(["(", ")", "[", "]", ".", "*", "+", "?", "^", "$", "|", "\\"])(
  "%s is a character like any other",
  (character) => {
    const nodes = [node("plain", "p"), node(`a ${character} b`, "q")];
    expect(findNodes(nodes, character)).toEqual({
      matches: [nodes[1]],
      total: 1,
    });
  },
);

test("ten at most by default, as many as asked for otherwise, the best ones, and the total counts them all", () => {
  const nodes = [
    ...Array.from({ length: 11 }, (_, i) => node(`Big cell ${i}`)),
    node("Cell"),
  ];
  const first = findNodes(nodes, "cell");
  expect(first.total).toBe(12);
  expect(first.matches).toHaveLength(10);
  // The best one is the last of the data
  expect(first.matches[0]).toBe(nodes[11]);
  expect(found(nodes, "cell", 2)).toEqual(["Cell", "Big cell 0"]);
  expect(findNodes(nodes, "cell", 2).total).toBe(12);
  expect(found(nodes, "cell", 20)).toHaveLength(12);
});

test("a node without a label, as unchecked data may have, is found by its id and breaks nothing", () => {
  const nodes = [
    { id: "heart-1" },
    { id: "heart-2", label: null },
    node("Heart", "x"),
  ] as unknown as GraphNode[];
  expect(findNodes(nodes, "heart").matches).toEqual([
    nodes[2],
    nodes[0],
    nodes[1],
  ]);
  expect(findNodes(nodes, "undefined").total).toBe(0);
  expect(findNodes(nodes, "null").total).toBe(0);
});

test("a label or id of thousands of accents, as hostile data may have, is searched at once", () => {
  // Sorting them takes the square of their number: these took over three seconds
  const marks = `a${"\u0301\u0316".repeat(50_000)}`;
  // An id can be no longer than 16,383 characters, so forty of them: each its own by its last letter
  const hostile = Array.from({ length: 40 }, (_, i) =>
    node(marks, `${marks.slice(0, 16_382)}${String.fromCharCode(65 + i)}`),
  );
  const nodes = [...hostile, node("Heart")];
  const start = performance.now();
  expect(findNodes(nodes, "heart").matches).toEqual([nodes[40]]);
  expect(performance.now() - start).toBeLessThan(500);
});

test("no more than thirty marks on one letter are put in order, in a label, an id or a query", () => {
  const sorted = vi.spyOn(String.prototype, "normalize");
  const marks = `a${"\u0301\u0316".repeat(400)}b`;
  const nodes = [node(marks, marks)];
  expect(findNodes(nodes, marks).matches).toEqual(nodes);
  expect(findNodes(nodes, "ab").matches).toEqual(nodes);
  const longest = sorted.mock.contexts.map((text) =>
    Math.max(
      ...String(text)
        .split(/\P{M}/u)
        .map((run) => run.length),
    ),
  );
  sorted.mockRestore();
  expect(longest.length).toBeGreaterThan(3);
  expect(Math.max(...longest)).toBeLessThanOrEqual(30);
});

test("a label or id that is a number, as unchecked data may have, is found as it is written", () => {
  const nodes = [{ id: 7, label: 2107 }] as unknown as GraphNode[];
  expect(findNodes(nodes, "210").total).toBe(1);
  expect(findNodes(nodes, "7").total).toBe(1);
});

test.each([0, -1])(
  "with a limit of %i nothing is shown, and the total still counts",
  (limit) => {
    const nodes = [node("Cell 1"), node("Cell 2"), node("Cell 3")];
    expect(findNodes(nodes, "cell", limit)).toEqual({ matches: [], total: 3 });
  },
);

test("a node without a label is found by no letter that its id has not", () => {
  const nodes = [{ id: "7" }] as unknown as GraphNode[];
  const letters = [..."abcdefghijklmnopqrstuvwxyz"];
  expect(letters.filter((one) => findNodes(nodes, one).total > 0)).toEqual([]);
  expect(findNodes(nodes, "7").total).toBe(1);
});

test.each([
  ["in the label", "Aortic \t\n arch", "aortic arch"],
  ["in the query", "Aortic arch", "aortic \t  arch"],
])("any white space between two words is one space: %s", (_, label, query) => {
  expect(found([node(label)], query)).toEqual([label]);
});

test("what stands after the first 1,000 characters of a label or id is not searched", () => {
  const long = (end: string) => `${"x".repeat(1000 - end.length)}${end}`;
  const nodes = [
    node(long("heart"), "a"),
    node(`${long("")}liver`, "b"),
    node("Lung", `${long("")}spleen`),
  ];
  expect(findNodes(nodes, "heart").matches).toEqual([nodes[0]]);
  expect(findNodes(nodes, "liver").total).toBe(0);
  expect(findNodes(nodes, "spleen").total).toBe(0);
});
