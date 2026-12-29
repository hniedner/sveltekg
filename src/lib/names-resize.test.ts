// A crowded graph whose view gets another size and then the one of before: the names that were there are there again.
import { expect, test } from "vitest";
import { withFonts } from "../../test/label-stage.ts";
import { RESIZE } from "../../test/resize-graph.ts";
import { wholeView } from "../../test/whole-view.ts";

withFonts();

const VIEW = { width: 580, height: 359 };

test.each([
  ["radial", "lower", { width: 580, height: 198 }],
  ["radial", "narrower", { width: 320, height: 359 }],
  ["force", "lower", { width: 580, height: 198 }],
] as const)(
  "%s: after a %s view and back every name is there again",
  (layout, _, small) => {
    const view = wholeView(RESIZE, {
      ...{ view: VIEW, layout, way: "plain" },
      options: { center: ["n0"] },
    });
    // By the number each begins with, also where it is cut or on several lines
    const named = () =>
      view.drawnLabels().flatMap(({ does, text }) => {
        const number = does === "fill" && /^(\d+) /.exec(text)?.[1];
        return number ? [Number(number)] : [];
      });
    const before = named();
    view.resize(small);
    // The case is one in which the small view has no room for all of them
    expect(named().length).toBeLessThan(before.length);
    view.resize(VIEW);
    const now = new Set(named());
    expect(before.filter((number) => !now.has(number))).toEqual([]);
  },
);
