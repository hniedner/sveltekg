import { expect, test } from "vitest";
import { pathOne } from "./path-one.ts";

// Windows compiles the place on the line some ten times over, and each branch in it makes that much longer: with two
// paths that had some, the first picture came after 6 seconds (docs/decisions/002-graph-stack.md)
test("the place on a line is worked out without a branch", () => {
  const { glsl } = pathOne();
  const code = glsl.replace(/\/\/.*$/gm, "");
  expect(code.match(/\b(if|for|while|switch|do)\b/g)).toBeNull();
  // One that returns early branches as well
  const functions = code.split(/^\}$/m).filter((each) => each.includes("{"));
  expect(functions.length).toBeGreaterThan(1);
  for (const each of functions)
    expect(each.match(/\breturn\b/g)).toHaveLength(1);
});
