// The components' own words. That an application's go before them is tested with each component.
import { expect, test } from "vitest";
import {
  DEFAULT_LAYOUT_MESSAGES,
  DEFAULT_LEGEND_MESSAGES,
  DEFAULT_MESSAGES,
  DEFAULT_SEARCH_MESSAGES,
} from "./messages.ts";

test.each([
  ["graph", DEFAULT_MESSAGES],
  ["layouts", DEFAULT_LAYOUT_MESSAGES],
  ["names of layouts", DEFAULT_LAYOUT_MESSAGES.names],
  ["legend", DEFAULT_LEGEND_MESSAGES],
  ["search", DEFAULT_SEARCH_MESSAGES],
])("no text of the %s is blank", (_, messages) => {
  const blank = Object.entries(messages).filter(
    ([, text]) => typeof text === "string" && text.trim() === "",
  );
  expect(blank).toEqual([]);
});

test.each([
  [0, 0, "0 nodes found"],
  [1, 1, "1 node found"],
  [3, 3, "3 nodes found"],
  [0, 1, "0 of 1 nodes shown"],
  [10, 11, "10 of 11 nodes shown"],
])("of %i matches of %i it says: %s", (shown, total, said) => {
  expect(DEFAULT_SEARCH_MESSAGES.count(shown, total)).toBe(said);
});

test.each([
  ["Heart", "organ", "Heart, organ"],
  ["Heart", undefined, "Heart"],
  [" Heart\n", "organ", "Heart, organ"],
  ["", "organ", "Node without a label, organ"],
  [" ", undefined, "Node without a label"],
])("a node labelled %j of the type %s is called: %s", (label, type, name) => {
  expect(DEFAULT_MESSAGES.node(label, type)).toBe(name);
});

test("in the text an edge is named by its relation, and by its direction where it has none", () => {
  const { leaving, arriving } = DEFAULT_MESSAGES;
  expect([leaving("part of"), leaving(undefined)]).toEqual(["part of:", "to:"]);
  expect([arriving("part of"), arriving(undefined)]).toEqual([
    "part of, from:",
    "from:",
  ]);
});
