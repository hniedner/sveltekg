// How a name is broken into the lines of a box: what of it can be read there, and whether all of it is.
import { expect, test } from "vitest";
import { shorten } from "../label-text.ts";
import { broken } from "./lines.ts";

// A character is 10 px wide
const width = (text: string) => 10 * text.length;
const cut = (text: string, most: number) => shorten(text, width, most);
const written = (name: string, most: number) => broken(name, width, cut, most);

test.each<[string, string, number, string[]]>([
  ["that fits", "aaa bbb", 100, ["aaa bbb"]],
  ["that fills a line to the last pixel", "aaaa bbbb", 90, ["aaaa bbbb"]],
  ["that is wider", "aaaa bbbb cccc", 90, ["aaaa bbbb", "cccc"]],
  ["on three full lines", "a b c d e f", 30, ["a b", "c d", "e f"]],
  ["with more than one blank", "  aa \t\n bb ", 100, ["aa bb"]],
  ["of nothing but blanks", "   ", 100, []],
])("a name %s stands whole on its lines", (_, name, most, lines) => {
  expect(written(name, most)).toEqual({ lines, isCut: false });
});

test.each<[string, string, string[]]>([
  [
    "longer than three lines",
    "aaaaa bbbbb ccccc ddddd",
    ["aaaaa", "bbbbb", "cccc…"],
  ],
  ["with a word that is wider than a line", "abcdefgh ij", ["abcd…", "ij"]],
])("a name %s is cut, and is told as cut", (_, name, lines) => {
  expect(written(name, 50)).toEqual({ lines, isCut: true });
});
