// The view as names of full size would need it.
import { expect, test } from "vitest";
import { UNSEEN, viewOf } from "./seen.ts";

test("letters of half their size need the room that full ones need in a view twice as wide and high", () => {
  const seen = { ...UNSEEN, view: { width: 800, height: 500 } };
  expect(viewOf({ ...seen, letters: 0.5 })).toEqual({
    width: 1600,
    height: 1000,
  });
  expect(viewOf(seen)).toEqual(seen.view);
});
