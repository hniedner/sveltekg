// data.ts by itself: what the package's keys lead back to
import { expect, test } from "vitest";
import { givenOf } from "./data.ts";

// No caller is to pass a text of the application's that keyOf has not made a key of: a text can look like a key, as
// U+0000 n1 does, and would come back as another value. This only keeps a slip from throwing
test.each(["\u0000", "\u0000z1", "\u0000part of", "\u0000bfoo"])(
  "a safety net: givenOf gives back as it is %j, which keyOf did not make",
  (text) => {
    expect(givenOf(text)).toBe(text);
  },
);
