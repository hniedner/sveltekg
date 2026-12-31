// Where the menu stands, what closes it by a scroll, and who has the focus while it changes and after it. In a real
// window: site/browser/menu.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import MenuHost from "../../test/MenuHost.svelte";
import { GraphMenu, type GraphMenuItem, type GraphMenuProps } from "./index.ts";

// jsdom lays nothing out. A letter is 10 pixels wide here and an item 20 high
beforeEach(() => {
  const size = (
    of: HTMLElement,
    side: "clientWidth" | "clientHeight" | "offsetWidth" | "offsetHeight",
    get: (this: HTMLElement) => number,
  ) => vi.spyOn(of, side, "get").mockImplementation(get);
  size(document.documentElement, "clientWidth", () => 400);
  size(document.documentElement, "clientHeight", () => 300);
  size(HTMLElement.prototype, "offsetWidth", function () {
    const all = [...this.children].map((one) => one.textContent.trim().length);
    return 10 * Math.max(...all);
  });
  size(HTMLElement.prototype, "offsetHeight", function () {
    return 20 * this.children.length;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const button = () =>
  document.body.appendChild(document.createElement("button"));
const itemsOf = (...labels: string[]) =>
  labels.map((label) => ({ label, onselect: vi.fn() }));

// Opened from a button that had the focus
function opened(props: Partial<GraphMenuProps> = {}) {
  const opener = button();
  opener.focus();
  const onclose = vi.fn(() => void view.rerender({ at: undefined }));
  const view = render(GraphMenu, {
    at: { x: 10, y: 20 },
    items: itemsOf("Expand", "Copy"),
    label: "Heart",
    onclose,
    ...props,
  });
  return { opener, onclose, ...view };
}

function standing() {
  const { left, top } = screen.getByRole("menu").style;
  return { left, top };
}
// The item that has the focus
const focused = () =>
  screen
    .getAllByRole("menuitem")
    .find((one) => one === document.activeElement)
    ?.textContent.trim();

test("it stands at its point, before it where there is no room after it, and goes to another one", async () => {
  const { rerender } = opened();
  expect(standing()).toEqual({ left: "10px", top: "20px" });
  await rerender({ at: { x: 390, y: 290 } });
  expect(standing()).toEqual({ left: "330px", top: "250px" });
});

test("it stands in the window too where its words change in the step that opens it, and with no size until it is open", async () => {
  const sizes = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
  sizes.mockImplementation(function (this: HTMLElement) {
    return this.style.display === "block" ? 20 * this.children.length : 0;
  });
  const { rerender } = opened({ at: undefined });
  const items = itemsOf("Expand Heart", "Copy Heart");
  await rerender({ at: { x: 390, y: 290 }, items });
  expect(standing().top).toBe("250px");
});

type Item = { -readonly [Part in keyof GraphMenuItem]: GraphMenuItem[Part] };

// Its application changes them in place
function changing(...labels: string[]) {
  const { component } = render(MenuHost, { start: { x: 350, y: 20 }, labels });
  const { items } = component as unknown as { items: Item[] };
  return (change: (items: Item[]) => void) => {
    change(items);
    flushSync();
  };
}

test("an item that is renamed while it is open has the menu find its place anew", () => {
  const change = changing("Copy", "Cut");
  expect(standing().left).toBe("350px");
  change((items) => (items[1].label = "Cut it out"));
  expect(standing().left).toBe("250px");
});

test("items that change leave the focus on the one that has it, and where that is gone the menu itself gets it", async () => {
  const change = changing("Expand", "Copy", "Cut");
  await fireEvent.keyDown(document.activeElement!, { key: "End" });
  change((items) => items.push(...itemsOf("Remove")));
  expect(focused()).toBe("Cut");
  change((items) => items.splice(1));
  expect(document.activeElement).toBe(screen.getByRole("menu"));
});

test.each([
  ["down", { scrollY: 40 }],
  ["sideways", { scrollX: 40 }],
])("the page that is scrolled %s closes it", async (_, to) => {
  const { onclose } = opened();
  vi.stubGlobal("scrollX", 0);
  await fireEvent.scroll(document);
  expect(onclose).not.toHaveBeenCalled();
  for (const [side, by] of Object.entries(to)) vi.stubGlobal(side, by);
  await fireEvent.scroll(document);
  expect(onclose).toHaveBeenCalledTimes(1);
});

test("neither the focus that it takes nor the one that it gives back scrolls the page", async () => {
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  const { opener, rerender } = opened();
  focus.mockClear();
  await rerender({ at: { x: 1, y: 2 } });
  await rerender({ at: undefined });
  await rerender({ at: { x: 1, y: 2 } });
  expect(focus.mock.contexts).toContain(opener);
  expect(focus.mock.contexts).toContain(screen.getAllByRole("menuitem")[0]);
  for (const how of focus.mock.calls)
    expect(how).toEqual([{ preventScroll: true }]);
});

test("what is chosen finds the menu closed, and the focus back where it was", async () => {
  const found: unknown[] = [];
  const opener = button();
  opener.focus();
  render(MenuHost, {
    start: { x: 10, y: 20 },
    labels: ["Rename"],
    onselect: () =>
      found.push(document.activeElement, screen.queryByRole("menu")),
  });
  await fireEvent.click(screen.getByRole("menuitem"));
  expect(found).toEqual([opener, null]);
});

test("a press that closes it and takes the focus to nothing does not keep it, but another element does", async () => {
  vi.useFakeTimers();
  const { opener, rerender } = opened();
  await fireEvent.pointerDown(document.body);
  expect(document.activeElement).toBe(opener);
  // As the browser does next, for the same press
  opener.blur();
  vi.runAllTimers();
  expect(document.activeElement).toBe(opener);
  await rerender({ at: { x: 1, y: 2 } });
  await fireEvent.pointerDown(document.body);
  const other = button();
  other.focus();
  vi.runAllTimers();
  expect(document.activeElement).toBe(other);
});

test("another point opens it anew, at its first item", async () => {
  const { rerender } = opened({ items: itemsOf("Expand", "Copy", "Cut") });
  await fireEvent.keyDown(document.activeElement!, { key: "End" });
  expect(focused()).toBe("Cut");
  await rerender({ at: { x: 30, y: 40 } });
  expect(focused()).toBe("Expand");
});

test("the menu is measured where it has all the room, not where it stands, squeezed by the window's edge", () => {
  // As a browser does: no wider than what is left of the window from where it stands
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      const all = [...this.children].map(
        (one) => one.textContent.trim().length,
      );
      return Math.min(10 * Math.max(...all), 400 - parseFloat(this.style.left));
    },
  );
  const change = changing("Copy", "Cut");
  change((items) => (items[1].label = "Cut it out"));
  expect(standing().left).toBe("250px");
});
