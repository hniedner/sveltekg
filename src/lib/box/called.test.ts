// What the button over a node is called by: a box with its note, a dot by its name and type.
import { expect, test } from "vitest";
import { calledBy, type BoxStyles } from "./styles.js";

const boxes = {
  of: ({ type }: { type: string }) => (type === "term" ? {} : undefined),
  note: () => "C9335",
} as unknown as Pick<BoxStyles, "of" | "note">;
const node = (type: string) => ({ id: "a", label: "Cyst", type });

test.each<[string, string, boolean, [string, string | undefined]]>([
  ["a dot, among nodes of one type", "organ", false, ["Cyst", "organ"]],
  ["a box, among nodes of one type", "term", false, ["Cyst, C9335", undefined]],
  [
    "a box, where types tell nodes apart",
    "term",
    true,
    ["Cyst, C9335", "term"],
  ],
])("%s is called by what it shows", (_, type, typed, called) => {
  expect(calledBy(boxes, typed)(node(type))).toEqual(called);
});
