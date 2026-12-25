import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { knowHeights } from "./own-height.ts";

afterEach(() => vi.unstubAllGlobals());

const known = () => {
  const registerProperty = vi.fn<(one: PropertyDefinition) => void>();
  vi.stubGlobal("CSS", { registerProperty });
  return registerProperty;
};
const inShadow = () => {
  const root = document.createElement("div").attachShadow({ mode: "open" });
  return root.appendChild(document.createElement("div"));
};

test("in a shadow root the page is told of the properties as the stylesheet has them", () => {
  const told = known();
  knowHeights(inShadow());
  const css = readFileSync("src/lib/styles.css", "utf8");
  const rules = [...css.matchAll(/@property (\S+) \{([^}]*)\}/g)].map(
    ([, name, body]) => {
      const of = (field: string) =>
        new RegExp(`${field}: "?([^";]*)`).exec(body)![1];
      return {
        ...{ name, syntax: of("syntax"), inherits: of("inherits") === "true" },
        initialValue: of("initial-value"),
      };
    },
  );
  expect(rules).toHaveLength(2);
  expect(told.mock.calls.map(([one]) => one)).toEqual(rules);
});

test("a second graph there does not fail on what is known, and one in the page tells nothing", () => {
  const told = known().mockImplementation(() => {
    throw new Error("InvalidModificationError");
  });
  expect(() => knowHeights(inShadow())).not.toThrow();
  told.mockClear();
  knowHeights(document.body);
  expect(told).not.toHaveBeenCalled();
});
