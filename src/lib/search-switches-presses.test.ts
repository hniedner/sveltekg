// The presses and keys at the two switches that keep the focus where it is, and what turning one does to the list.
// What only a browser shows of it is site/browser/search-switches.spec.ts.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch } from "./index.ts";

const nodes = [
  { id: "a", label: "Heart valve" },
  { id: "b", label: "Heart" },
];
const NAMES = ["Exact", "Case sensitive"];

const field = () => screen.getByRole<HTMLInputElement>("combobox");
const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name });
// The word beside a box, which turns it too
const word = (name: string) => box(name).labels![0];
const options = () =>
  screen.queryAllByRole("option").map((one) => one.textContent.trim());
const active = () => field().getAttribute("aria-activedescendant");

async function type(value: string): Promise<void> {
  field().focus();
  await fireEvent.input(field(), { target: { value } });
}

const open = () =>
  render(GraphSearch, { nodes, onchoose: vi.fn(), switches: true });

// `fireEvent` answers false where the browser is kept from what it does by itself, as to give the focus at a press
test.each(NAMES)(
  'with the focus in the field, a press at "%s" leaves it there',
  async (name) => {
    open();
    await type("heart");
    for (const where of [box(name), word(name)])
      expect(await fireEvent.mouseDown(where)).toBe(false);
  },
);

test.each(NAMES)(
  'with the focus elsewhere, a press at "%s" and at its word is the browser\'s, which gives the box the focus',
  async (name) => {
    open();
    expect(await fireEvent.mouseDown(box(name))).toBe(true);
    expect(await fireEvent.click(word(name))).toBe(true);
    expect(box(name).checked).toBe(true);
  },
);

test.each(NAMES)(
  'with the focus in the field, a click on the word "%s" turns its box once, and the browser gives it no focus',
  async (name) => {
    open();
    await type("heart");
    for (const checked of [true, false]) {
      // Kept from the browser, which would give the box the focus and turn it once more
      expect(await fireEvent.click(word(name))).toBe(false);
      expect(box(name).checked).toBe(checked);
    }
    expect(document.activeElement).toBe(field());
  },
);

test.each(NAMES)(
  'with the focus in the field, a click on the box "%s" itself turns it as usual',
  async (name) => {
    open();
    await type("heart");
    expect(await fireEvent.click(box(name))).toBe(true);
    expect(box(name).checked).toBe(true);
  },
);

test.each(NAMES)(
  'Enter on "%s" is kept from a form around the search, Space and Tab are left to the box',
  async (name) => {
    open();
    const isLeft = (key: string) => fireEvent.keyDown(box(name), { key });
    expect(await isLeft("Enter")).toBe(false);
    expect(await isLeft(" ")).toBe(true);
    expect(await isLeft("Tab")).toBe(true);
  },
);

test.each(NAMES)(
  'after "%s" is turned with the list open, none of the matches is active',
  async (name) => {
    open();
    await type("Heart");
    await fireEvent.keyDown(field(), { key: "ArrowUp" });
    expect(active()).not.toBeNull();
    await fireEvent.click(box(name));
    expect(options()).not.toEqual([]);
    expect(active()).toBeNull();
  },
);

test.each(NAMES)(
  'a list closed by Escape stays closed when "%s" is turned',
  async (name) => {
    open();
    await type("Heart");
    await fireEvent.keyDown(field(), { key: "Escape" });
    await fireEvent.click(box(name));
    expect(box(name).checked).toBe(true);
    expect(options()).toEqual([]);
  },
);
