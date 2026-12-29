// A crowded graph whose view gets another size and then the one of before: the names that were there are there again.
import { expect, test } from "vitest";
import { withFonts } from "../../test/label-stage.ts";
import type { Cover } from "./names/choice.ts";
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

// Without a way of labels, so that the very names that the graph is fitted with are looked at
const stage = (
  layout: "radial" | "hierarchy" | "force",
  covers: Cover[] = [],
) => {
  const view = wholeView(RESIZE, {
    ...{ view: VIEW, layout, options: { center: ["n0"] }, covers },
  });
  const sides = () => view.names().map(({ id, side }) => `${id} ${side}`);
  return { ...view, sides };
};

test.each(["radial", "hierarchy", "force"] as const)(
  "%s: the size of before has the names of before, at the same sides, whatever sizes came between and what changed in them",
  (layout) => {
    const { sides, resize, choose } = stage(layout);
    const before = sides();
    for (let step = 1; step <= 12; step += 1) {
      resize({ width: 580 - 12 * step, height: 359 - 13 * step });
      sides();
    }
    const small = sides();
    expect(small.length).toBeLessThan(before.length);
    // As for another font, or names in another way
    choose();
    expect(sides().length).toBeGreaterThan(0);
    resize({ width: 500, height: 300 });
    resize(VIEW);
    expect(sides()).toEqual(before);
  },
);

test("what changes in a size that stays leaves the names where they stand", () => {
  const { sides, resize, choose } = stage("force");
  resize({ width: 560, height: 340 });
  const before = sides();
  choose();
  expect(sides()).toEqual(before);
});

test("in a view that the user has moved, too, a name stays where it stands by now, and not where it stood first in this size", () => {
  const covers: Cover[] = [];
  const { names, sides, resize, choose } = stage("radial", covers);
  resize({ width: 760, height: 480 }, "moved");
  const first = sides();
  // Each name in turn has something laid over it, and is free again
  const moved = names().flatMap(({ id, x, y, width, height }) => {
    covers.push({ x, y, width, height });
    choose();
    const now = sides().find((one) => one.startsWith(`${id} `));
    covers.pop();
    choose();
    const later = sides().find((one) => one.startsWith(`${id} `));
    const isElsewhere = now !== undefined && !first.includes(now);
    return isElsewhere ? [[now, later]] : [];
  });
  expect(moved.length).toBeGreaterThan(5);
  expect(moved.filter(([now, later]) => now !== later)).toEqual([]);
});

test.each(["radial", "hierarchy", "force"] as const)(
  "%s: while the view gets a little smaller all names stay in sight, and none comes that was not there",
  (layout) => {
    const { sides, resize } = stage(layout);
    const before = sides();
    resize({ width: 574, height: 355 }, "passing");
    expect(sides()).toEqual(before);
    resize({ width: 510, height: 316 }, "passing");
    expect(sides()).toEqual(before);
  },
);

test("in a view that is much smaller at once, names give way to it at once", () => {
  const { sides, resize } = stage("radial");
  const before = sides();
  resize({ width: 580, height: 198 }, "passing");
  expect(sides().length).toBeLessThan(before.length);
  expect(sides().length).toBeGreaterThan(0);
});
