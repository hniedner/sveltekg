import { expect, test } from "vitest";
import { nodeClick } from "./pointer.ts";

test.each([
  [{}, false],
  [{ ctrlKey: true }, true],
  [{ metaKey: true }, true],
  [{ shiftKey: true }, true],
  [{ altKey: true }, false],
])("a click with %j is additive: %s", (keys, additive) => {
  expect(nodeClick(new MouseEvent("click", keys))).toEqual({ additive });
});
