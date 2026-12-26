// A menu and a search with thousands of entries: the work grows with their number, not with its square. Counted is what
// the searches through an array of a thousand or more look at; a loop that is written out is not seen.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { GraphMenu, GraphSearch } from "./index.ts";

/** Runs `act`, and answers how many elements `filter`, `indexOf`, `includes` and their kind have looked at */
async function lookedAt(act: () => unknown): Promise<number> {
  let looked = 0;
  const methods = Array.prototype as unknown as Record<
    string,
    (...all: unknown[]) => unknown
  >;
  const ends: (() => void)[] = [];
  const watch = (
    name: string,
    of: (list: unknown[], found: unknown, all: unknown[]) => number,
  ) => {
    const real = methods[name];
    methods[name] = function (this: unknown[], ...all: unknown[]) {
      const found = real.apply(this, all);
      if (this.length >= 1_000) looked += of(this, found, all);
      return found;
    };
    ends.push(() => (methods[name] = real));
  };
  // A search from a place on, up to what it has found
  const toFound = (list: unknown[], found: unknown, all: unknown[]) => {
    const from = (all[1] as number | undefined) ?? 0;
    return typeof found === "number" && found >= 0
      ? found - from + 1
      : list.length - from;
  };
  watch("indexOf", toFound);
  watch("includes", toFound);
  // It goes through all of them
  watch("filter", (list) => list.length);
  try {
    await act();
  } finally {
    ends.forEach((end) => end());
  }
  return looked;
}

const textsOf = (selector: string) =>
  [...document.querySelectorAll(selector)].map((one) => one.textContent.trim());

test("a menu of 5,000 items goes through them a few times each, not once for each", async () => {
  const items = Array.from({ length: 5_000 }, (_, i) => ({
    ...{ label: `Item ${i}`, onselect: () => undefined },
  }));
  const looked = await lookedAt(() =>
    render(GraphMenu, {
      ...{ at: { x: 1, y: 1 }, items, label: "m" },
      onclose: () => undefined,
    }),
  );
  expect(screen.getAllByRole("menuitem", { hidden: true })).toHaveLength(5_000);
  expect(looked).toBeLessThan(50 * 5_000);
}, 60_000);

test("a search with 4,000 matches of 1,000 letters compares each with a few, and tells those that look alike apart", async () => {
  // All of one length, and alike but for their ends; the last two are one name
  const nodes = Array.from({ length: 4_000 }, (_, i) => ({
    id: `x${i}`,
    label: `${"n".repeat(994)}${String(Math.min(i, 3_998)).padStart(6, "0")}`,
  }));
  render(GraphSearch, { nodes, limit: 5_000, onchoose: () => undefined });
  const looked = await lookedAt(() =>
    fireEvent.input(screen.getByRole("combobox"), { target: { value: "nnn" } }),
  );
  expect(document.querySelectorAll("[role=option]")).toHaveLength(4_000);
  expect(textsOf("[role=option] small")).toEqual(["(x3998)", "(x3999)"]);
  expect(looked).toBeLessThan(50 * 4_000);
}, 60_000);
