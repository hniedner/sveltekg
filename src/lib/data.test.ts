// data.ts by itself: what the package's keys lead back to
import { expect, test } from "vitest";
import { givenOf } from "./data.ts";

// The end of an edge that is too long for a key is one, in the warning for it. This is no leave to pass any text of the
// application's: one can look like a key, as U+0000 n1 does, and comes back as another value
test.each(["\u0000", "\u0000z1", "\u0000part of", "\u0000bfoo"])(
  "a safety net: givenOf gives back as it is %j, which keyOf did not make",
  (text) => {
    expect(givenOf(text)).toBe(text);
  },
);
