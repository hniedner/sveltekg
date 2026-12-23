// How the keys and the button of the current node ask for its menu, and how the focus comes back from one. With a real
// menu: site/browser/context-menu.spec.ts
import { cleanup, fireEvent, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test, vi } from "vitest";
import { NODES, shown } from "../../test/graph-keys.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

const CONTEXT = { key: "ContextMenu" };
test("the menu key and Shift+F10 ask for the node's menu once, at the middle of the button, whether or not the browser sends an event as well", async () => {
  const { heard, button } = shown();
  button().focus();
  vi.spyOn(button(), "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 20, 30, 40),
  );
  heard.length = 0;
  for (const key of [CONTEXT, { key: "F10", shiftKey: true }]) {
    expect(await fireEvent.keyDown(button(), key)).toBe(false);
    expect(await fireEvent.contextMenu(button())).toBe(false);
  }
  expect(heard).toEqual(["menu a 25 40", "menu a 25 40"]);
  await fireEvent.keyDown(button(), { ...CONTEXT, repeat: true });
  expect(heard).toHaveLength(2);
  // Without a key, as assistive technology may ask
  await fireEvent.keyDown(button(), { key: "Escape" });
  await fireEvent.contextMenu(button());
  await fireEvent.contextMenu(button());
  expect(heard).toHaveLength(4);
});

test("a key alone asks for the menu, and so does assistive technology before any key", async () => {
  const { heard, button } = shown();
  await fireEvent.contextMenu(button());
  expect(heard).toEqual(["menu a 0 0"]);
  await fireEvent.keyDown(button(), CONTEXT);
  expect(heard).toEqual(["menu a 0 0", "menu a 0 0"]);
});

test("the description names the keys for a menu only where the application listens to them", () => {
  shown();
  const words = () =>
    screen.getByRole("application").getAttribute("aria-describedby")!;
  const text = () => document.getElementById(words())!.textContent;
  expect(text()).toContain(DEFAULT_MESSAGES.menuKeys);
  cleanup();
  shown({ menu: false });
  expect(text()).not.toContain(DEFAULT_MESSAGES.menuKeys);
});

test("without a listener for menus, and while the graph is out of sight, no key asks for one", async () => {
  const none = shown({ menu: false });
  none.button().focus();
  none.heard.length = 0;
  expect(await fireEvent.keyDown(none.button(), CONTEXT)).toBe(true);
  expect(await fireEvent.contextMenu(none.button())).toBe(true);
  expect(none.heard).toEqual([]);
  // The other keys are the graph's all the same
  expect(await fireEvent.keyDown(none.button(), { key: "0" })).toBe(false);
  expect(none.heard).toEqual(["whole"]);
  cleanup();
  const hidden = shown({ arranging: true });
  hidden.button().focus();
  await fireEvent.keyDown(hidden.button(), CONTEXT);
  await fireEvent.contextMenu(hidden.button());
  expect(hidden.heard).toEqual([]);
});

test("coming back from a menu is no arrival, but from another element it is", () => {
  const { heard, press, button } = shown();
  const keys = button();
  const menu = document.body.appendChild(document.createElement("div"));
  menu.setAttribute("role", "menu");
  const item = menu.appendChild(document.createElement("button"));
  const other = document.body.appendChild(document.createElement("button"));
  press(NODES[1]);
  item.focus();
  keys.focus();
  flushSync();
  expect(heard).toEqual(["current b"]);
  expect(keys.classList.contains("skg-ring")).toBe(false);
  other.focus();
  keys.focus();
  flushSync();
  expect(heard).toEqual(["current b", "current b"]);
  expect(keys.classList.contains("skg-ring")).toBe(true);
  menu.remove();
  other.remove();
});
