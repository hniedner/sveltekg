// How a name is broken into the lines of a box: what of it can be read there, and whether all of it is.
import { expect, test } from "vitest";
import { shorten } from "../label-text.ts";
import { broken } from "./lines.ts";

// A character of one code unit is 10 px wide
const width = (text: string) => 10 * text.length;
const cut = (text: string, most: number) => shorten(text, width, most);
const written = (name: string, most: number, maxLines?: number) =>
  broken(name, width, cut, most, maxLines);

test.each<[string, string, number, string[]]>([
  ["that fits", "aaa bbb", 100, ["aaa bbb"]],
  ["that fills a line to the last pixel", "aaaa bbbb", 90, ["aaaa bbbb"]],
  ["that is wider", "aaaa bbbb cccc", 90, ["aaaa bbbb", "cccc"]],
  [
    "that needs many lines",
    "a b c d e f g h",
    30,
    ["a b", "c d", "e f", "g h"],
  ],
  ["with more than one blank", "  aa \t\n bb ", 100, ["aa bb"]],
  ["of nothing but blanks", "   ", 100, []],
])("a name %s stands whole on its lines", (_, name, most, lines) => {
  expect(written(name, most)).toEqual({ lines, isCut: false });
});

test.each<[string, string, number, string[]]>([
  [
    "is broken between two characters",
    "abcdefghijkl",
    50,
    ["abcde", "fghij", "kl"],
  ],
  ["begins on a line of its own", "ab cdefghij", 50, ["ab", "cdefg", "hij"]],
  ["leaves room for the word after it", "abcdefg hi", 50, ["abcde", "fg hi"]],
  ["is broken after a slash", "abc/defgh", 50, ["abc/", "defgh"]],
  ["is broken after a hyphen", "abc-defgh", 50, ["abc-", "defgh"]],
  [
    "is broken after the last slash that fits",
    "a/b/cdefg",
    50,
    ["a/b/", "cdefg"],
  ],
  ["has its slash too far on for that", "abcdefg/h", 50, ["abcde", "fg/h"]],
  ["keeps a sign at its start", "-1234567", 50, ["-1234", "567"]],
  ["of slashes alone is broken between them", "///////", 50, ["/////", "//"]],
  ["has a hyphen with a mark", "abc-\u0301defg", 50, ["abc-\u0301", "defg"]],
])("a word wider than a line %s", (_, name, most, lines) => {
  expect(written(name, most)).toEqual({ lines, isCut: false });
});

// A guard: so it is today
test("a word that fits on a line is not broken at its hyphen or slash", () => {
  expect(written("aa bb-cc", 60)).toEqual({
    lines: ["aa", "bb-cc"],
    isCut: false,
  });
  expect(written("aa bb/cc", 60).lines).toEqual(["aa", "bb/cc"]);
});

// Where not even one character fits, each line has one all the same
test.each<[string, string, number, string[]]>([
  ["of two code units", "𝐀𝐁𝐂", 30, ["𝐀", "𝐁", "𝐂"]],
  [
    "with their marks",
    "e\u0301e\u0301e\u0301",
    30,
    ["e\u0301", "e\u0301", "e\u0301"],
  ],
  ["after a hyphen", "abc-e\u0301f", 50, ["abc-", "e\u0301f"]],
  ["of joined emoji", "x👨‍👩‍👧y", 50, ["x", "👨‍👩‍👧", "y"]],
  ["wider than a line", "abc", 5, ["a", "b", "c"]],
])("no character %s is broken apart", (_, name, most, lines) => {
  expect(written(name, most)).toEqual({ lines, isCut: false });
});

test.each<[string, number, string[]]>([
  ["aaaaa bbbbb ccccc ddddd", 3, ["aaaaa", "bbbbb", "cccc…"]],
  ["aaaaa bbbbb ccccc", 1, ["aaaa…"]],
  ["abcdefghijkl", 2, ["abcde", "fghi…"]],
  ["abcdefgh", 1, ["abcd…"]],
])("of %j, on at most %i lines, the last is cut", (name, most, lines) => {
  expect(written(name, 50, most)).toEqual({ lines, isCut: true });
});

test.each<[string, number, string[]]>([
  ["aaaaa bbbbb ccccc", 3, ["aaaaa", "bbbbb", "ccccc"]],
  ["abcdefgh", 2, ["abcde", "fgh"]],
  ["aaaaa bbbbb", 50, ["aaaaa", "bbbbb"]],
])("%j, which needs no more than %i lines, is not cut", (name, most, lines) => {
  expect(written(name, 50, most)).toEqual({ lines, isCut: false });
});

// Each asks the canvas for a width, and a graph may have thousands of such names
test("a name of one very long word is broken with few measurements", () => {
  let asked = 0;
  const counted = (text: string) => {
    asked += 1;
    return width(text);
  };
  const { lines } = broken("a".repeat(1000), counted, cut, 220, undefined);
  expect(lines).toHaveLength(46);
  expect(asked).toBeLessThan(600);
});
