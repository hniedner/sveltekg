// The menu on its own. Where it stands, a real keyboard and pointer, and its looks: site/browser/menu.spec.ts
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphMenu, type GraphMenuProps } from "./index.ts";

const AT = { x: 10, y: 20 };
const LABELS = ["Expand", "Copy", "Cut", "Remove", "copy as text"];

// Its application: it holds `at`, and has the focus on a button of its own
async function open(disabled: string[] = [], labels = LABELS) {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const chosen: string[] = [];
  const onclose = vi.fn(() => void view.rerender({ at: undefined }));
  const items = labels.map((label, index) => ({
    label,
    disabled: disabled.includes(label),
    onselect: () => chosen.push(`${label} ${index}`),
  }));
  const props: GraphMenuProps = {
    at: undefined,
    items,
    label: "Heart",
    onclose,
  };
  const view = render(GraphMenu, props);
  expect(screen.queryByRole("menu")).toBeNull();
  await view.rerender({ at: AT });
  expect(screen.queryByRole("menu")).not.toBeNull();
  return { opener, chosen, onclose, ...view };
}

const item = (name: string) => screen.getByRole("menuitem", { name });
const focused = () => document.activeElement!.textContent.trim();
// Answers whether the key was left to the browser
const press = (key: string, held: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...held });

test("it is a menu with the application's name and its items, only while it has a place, and all its classes are the package's", async () => {
  const { rerender } = await open(["Cut"]);
  const menu = screen.getByRole("menu", { name: "Heart" });
  const items = screen.getAllByRole("menuitem");
  expect(items.map((one) => one.textContent.trim())).toEqual(LABELS);
  expect(items.map((one) => one.getAttribute("aria-disabled"))).toEqual(
    LABELS.map((label) =>
      label === "Cut" ? "true" : (expect.not.stringMatching("true") as unknown),
    ),
  );
  // By which the stylesheet strikes it through
  expect(items.map((one) => one.classList.contains("skg-disabled"))).toEqual(
    LABELS.map((label) => label === "Cut"),
  );
  for (const element of [menu, ...menu.querySelectorAll("*")])
    for (const name of element.classList) expect(name).toMatch(/^skg/);
  expect(menu.classList.length).toBeGreaterThan(0);
  await rerender({ at: undefined });
  expect(screen.queryByRole("menu")).toBeNull();
});

test("the focus is on the first item when it opens, and the arrows, Home and End move it, around the ends too", async () => {
  await open(["Expand", "Cut"]);
  expect(focused()).toBe("Expand");
  for (const [key, there] of [
    ["ArrowDown", "Copy"],
    // Disabled items get the focus too
    ["ArrowDown", "Cut"],
    ["End", "copy as text"],
    ["ArrowDown", "Expand"],
    ["ArrowUp", "copy as text"],
    ["ArrowUp", "Remove"],
    ["Home", "Expand"],
  ]) {
    // Kept from the browser, which would scroll the page
    expect(await press(key)).toBe(false);
    expect(focused()).toBe(there);
  }
});

test("a letter goes to the next item that begins with it, whatever its case and around the end; another letter, or one of a shortcut, moves nothing", async () => {
  await open(["Cut"]);
  for (const [key, there] of [
    ["c", "Copy"],
    ["c", "Cut"],
    ["C", "copy as text"],
    ["c", "Copy"],
    ["r", "Remove"],
    ["x", "Remove"],
    ["e", "Expand"],
  ]) {
    await press(key);
    expect([key, focused()]).toEqual([key, there]);
  }
  for (const held of ["ctrlKey", "metaKey", "altKey"]) {
    expect([held, await press("c", { [held]: true })]).toEqual([held, true]);
    expect([held, focused()]).toEqual([held, "Expand"]);
  }
});

test("a letter goes by the first one that is seen of a label, and a key that writes none goes nowhere", async () => {
  await open([], ["Expand", " Copy", "Shift it"]);
  await press("Shift");
  expect(focused()).toBe("Expand");
  await press("c");
  expect(focused()).toBe("Copy");
});

test("from the second item an arrow goes to the first, and from the menu itself, as after a press at its edge, to the last or the first", async () => {
  await open([], ["Expand", "Copy", "Cut"]);
  const menu = screen.getByRole("menu");
  await press("ArrowDown");
  await press("ArrowUp");
  expect(focused()).toBe("Expand");
  menu.focus();
  await press("ArrowUp");
  expect(focused()).toBe("Cut");
  menu.focus();
  await press("ArrowDown");
  expect(focused()).toBe("Expand");
});

test("an arrow that is held goes on from item to item", async () => {
  await open();
  await press("ArrowDown", { repeat: true });
  await press("ArrowDown", { repeat: true });
  expect(focused()).toBe("Cut");
});

test("items with the same label are items of their own", async () => {
  const { chosen } = await open([], ["Open", "Open"]);
  await fireEvent.click(screen.getAllByRole("menuitem")[1]);
  expect(chosen).toEqual(["Open 1"]);
});

test("a click on an item chooses it once, closes the menu once and gives the focus back", async () => {
  const { opener, chosen, onclose } = await open();
  await fireEvent.click(item("Copy"));
  expect(chosen).toEqual(["Copy 1"]);
  expect(onclose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("menu")).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(opener));
});

test("Space chooses the item that has the focus", async () => {
  const { chosen, onclose } = await open();
  await press("ArrowDown");
  expect(await press(" ")).toBe(false);
  expect(chosen).toEqual(["Copy 1"]);
  expect(onclose).toHaveBeenCalledTimes(1);
});

test("a click on a disabled item does nothing", async () => {
  const { chosen, onclose } = await open(["Copy"]);
  await fireEvent.click(item("Copy"));
  expect(chosen).toEqual([]);
  expect(onclose).not.toHaveBeenCalled();
  expect(screen.queryByRole("menu")).not.toBeNull();
});

test.each([
  ["Escape", {}],
  ["Tab", {}],
  ["Tab", { shiftKey: true }],
])(
  "%s (%o) closes it once, chooses nothing and gives the focus back",
  async (key, held) => {
    const { opener, chosen, onclose } = await open();
    await press("ArrowDown");
    await press(key, held);
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
    expect(onclose).toHaveBeenCalledTimes(1);
    expect(chosen).toEqual([]);
    expect(screen.queryByRole("menu")).toBeNull();
  },
);

test("closed by the application, it gives the focus back and tells of nothing", async () => {
  const { opener, onclose, rerender } = await open();
  await rerender({ at: undefined });
  await vi.waitFor(() => expect(document.activeElement).toBe(opener));
  expect(onclose).not.toHaveBeenCalled();
});

test("it closes also when what had the focus is gone, and opens again", async () => {
  const { opener, onclose, rerender } = await open();
  opener.remove();
  await press("Escape");
  expect(onclose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(document.body);
  await rerender({ at: { x: 1, y: 2 } });
  expect(focused()).toBe("Expand");
});

test("once it is closed or taken away, a press, a scroll and a resize tell the application of nothing", async () => {
  const { onclose, rerender, unmount } = await open();
  const all = async () => {
    await fireEvent.pointerDown(document.body);
    await fireEvent.mouseDown(document.body);
    await fireEvent.scroll(window);
    await fireEvent.resize(window);
  };
  await rerender({ at: undefined });
  await all();
  expect(onclose).not.toHaveBeenCalled();
  await rerender({ at: AT });
  unmount();
  await all();
  expect(onclose).not.toHaveBeenCalled();
});

// Which browsers open when the key that opened this one is let go: the focus is here by then
test("the browser's own menu does not open over it", async () => {
  await open();
  expect(await fireEvent.contextMenu(document.activeElement!)).toBe(false);
});

test("a press beside it, a scroll of something else and a resize close it, a press and a scroll in it do not", async () => {
  const { onclose, rerender } = await open();
  const again = async () => {
    expect(onclose).toHaveBeenCalledTimes(1);
    onclose.mockClear();
    await rerender({ at: { ...AT } });
  };
  await fireEvent.pointerDown(item("Copy"));
  await fireEvent.scroll(screen.getByRole("menu"));
  // The page's own, which has moved nothing
  await fireEvent.scroll(document);
  expect(onclose).not.toHaveBeenCalled();
  await fireEvent.pointerDown(document.body);
  await again();
  await fireEvent.scroll(document.body);
  await again();
  await fireEvent.resize(window);
  expect(onclose).toHaveBeenCalledTimes(1);
});

test("what is chosen may take the focus elsewhere, as to a dialog", async () => {
  const elsewhere = document.body.appendChild(document.createElement("input"));
  const props = {
    at: AT,
    label: "Heart",
    items: [{ label: "Rename", onselect: () => elsewhere.focus() }],
    onclose: () => void view.rerender({ at: undefined }),
  };
  const view = render(GraphMenu, props);
  await fireEvent.click(item("Rename"));
  await new Promise((done) => setTimeout(done, 5));
  expect(document.activeElement).toBe(elsewhere);
});

test("without an item it has the focus itself, and closes by Escape", async () => {
  const { onclose } = await open([], []);
  expect(document.activeElement).toBe(screen.getByRole("menu"));
  await press("ArrowDown");
  await press("Enter");
  await press("a");
  await press("Escape");
  expect(onclose).toHaveBeenCalledTimes(1);
});

test("a key that is held chooses nothing in the menu that it has opened, and does not press the button that gets the focus back", async () => {
  const { opener, chosen, onclose } = await open();
  for (const key of ["Enter", " "])
    expect(await press(key, { repeat: true })).toBe(false);
  expect([chosen, onclose.mock.calls]).toEqual([[], []]);
  await press("Enter");
  expect(chosen).toEqual(["Expand 0"]);
  expect(document.activeElement).toBe(opener);
  expect(await press("Enter", { repeat: true })).toBe(false);
  expect(await press("Enter", { repeat: true })).toBe(false);
  // The next time it is pressed it is the button's
  expect(await press("Enter")).toBe(true);
  expect(await press("Enter", { repeat: true })).toBe(true);
});

test("in a shadow root it works as elsewhere", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = host.attachShadow({ mode: "open" });
  const opener = root.appendChild(document.createElement("button"));
  opener.focus();
  const chosen: string[] = [];
  const onclose = vi.fn(() => void view.rerender({ at: undefined }));
  const items = ["Expand", "Copy"].map((label) => ({
    label,
    onselect: () => chosen.push(label),
  }));
  const view = render(
    GraphMenu,
    { at: AT, items, label: "Heart", onclose },
    { baseElement: root as unknown as HTMLElement },
  );
  const found = () =>
    [...root.querySelectorAll("[role=menuitem]")] as HTMLElement[];
  await fireEvent.pointerDown(found()[1], { composed: true });
  expect(onclose).not.toHaveBeenCalled();
  expect(root.activeElement).toBe(found()[0]);
  await fireEvent.keyDown(found()[0], { key: "ArrowDown" });
  expect(root.activeElement).toBe(found()[1]);
  await fireEvent.keyDown(found()[1], { key: "Enter" });
  expect(chosen).toEqual(["Copy"]);
  expect(root.activeElement).toBe(opener);
  host.remove();
});

test("an item may be an object that has its state in itself", async () => {
  class Item {
    label = "Expand";
    count = 0;
    onselect() {
      this.count += 1;
    }
  }
  const item = new Item();
  render(GraphMenu, {
    at: AT,
    label: "Heart",
    items: [item],
    onclose: () => undefined,
  });
  await fireEvent.click(screen.getByRole("menuitem"));
  expect(item.count).toBe(1);
});

test("where the application has put the focus elsewhere before it closes the menu, the focus stays there", async () => {
  const { rerender } = await open();
  const elsewhere = document.body.appendChild(document.createElement("input"));
  elsewhere.focus();
  await rerender({ at: undefined });
  await new Promise((done) => setTimeout(done, 5));
  expect(document.activeElement).toBe(elsewhere);
});
