import { expect, test } from "vitest";
import { unheard } from "./issues.ts";
import type { DataIssue } from "./types.ts";

const node = { id: "a", label: "Heart" };
const issue = (value: unknown, of?: typeof node): DataIssue => ({
  kind: "unusable-style",
  field: "color",
  value,
  of,
});

test("an issue is told from another by its node, its field and its value", () => {
  const first = issue("red");
  const other = issue("red", node);
  expect(unheard([], [first, issue("red"), other, issue("blue")])).toEqual([
    first,
    other,
    issue("blue"),
  ]);
  expect(unheard([first], [issue("red"), other])).toEqual([other]);
});

// As data may hold them: neither JSON.stringify nor String takes both
const circular: Record<string, unknown> = {};
circular.self = circular;
test.each([
  ["circular", circular],
  ["without a text form", { toString: 1, valueOf: 1 }],
  ["a bigint", 1n],
])("a value that is %s is an issue like any other", (_, value) => {
  expect(unheard([], [issue(value)])).toHaveLength(1);
});
