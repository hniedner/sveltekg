// Lines that would lie over each other each have a lane of their own, as far as there are lanes.
import { expect, test } from "vitest";
import { lanesFor } from "./lanes.ts";

test("there are no more than 500 lanes, and in the outermost the lines that find none lie over each other", () => {
  const spans = Array.from({ length: 502 }, (_, i) => ({
    key: String(i),
    from: 0,
    to: 1,
  }));
  const lanes = lanesFor(spans);
  expect(lanes).toHaveLength(500);
  expect(lanes.at(-1)).toEqual(["499", "500", "501"]);
});
