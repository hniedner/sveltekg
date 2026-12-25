// Which clicks count in a list whose entries may change while one is pressed. With a real pointer and finger:
// site/browser/changed-lists.spec.ts
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actOnce, pressedOnly } from "./press-list.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

function listed() {
  const list = document.body.appendChild(document.createElement("div"));
  for (const name of ["Rename", "Delete"]) {
    const word = document.createElement("i");
    word.textContent = name;
    list.appendChild(document.createElement("button")).append(word);
  }
  const chosen: string[] = [];
  const [rename, remove] = list.querySelectorAll("button");
  for (const one of [rename, remove])
    one.addEventListener("click", () => chosen.push(one.textContent));
  const leave = pressedOnly(list);
  const send = (type: string, to: Element, detail = 1) =>
    to.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, detail }),
    );
  return { list, chosen, rename, remove, leave, send };
}

test("a click on the entry that was pressed counts, wherever in it", () => {
  const { chosen, rename, send } = listed();
  send("pointerdown", rename.firstElementChild!);
  send("pointerup", rename);
  send("click", rename);
  expect(chosen).toEqual(["Rename"]);
});

test.each(["another entry", "the page beside the list"])(
  "a click on an entry does not count when %s was pressed",
  (what) => {
    const { chosen, rename, remove, send } = listed();
    send("pointerdown", what === "another entry" ? rename : document.body);
    send("pointerup", remove);
    expect(send("click", remove)).toBe(false);
    expect(chosen).toEqual([]);
  },
);

test("a click by a key or by assistive technology counts, also after a press elsewhere", () => {
  const { chosen, rename, remove, send } = listed();
  send("click", remove);
  send("pointerdown", rename);
  send("click", remove, 0);
  send("pointerup", rename);
  vi.advanceTimersByTime(1_000);
  send("click", remove);
  expect(chosen).toEqual(["Delete", "Delete", "Delete"]);
});

test("a press of long ago is not ended by the end of the one before it", () => {
  const { chosen, rename, remove, send } = listed();
  send("pointerdown", remove);
  send("pointercancel", remove);
  vi.advanceTimersByTime(300);
  send("pointerdown", rename);
  vi.advanceTimersByTime(1_000);
  send("click", remove);
  expect(chosen).toEqual([]);
});

// As where the browser takes a finger for a scroll
test("a press that the browser cancels ends too, after which a click that comes without one counts", () => {
  const { chosen, rename, remove, send } = listed();
  send("pointerdown", rename);
  send("pointercancel", rename);
  vi.advanceTimersByTime(1_000);
  send("click", remove);
  expect(chosen).toEqual(["Delete"]);
});

test("once the list is gone the page is not listened to", () => {
  const { leave, rename, remove, chosen, send } = listed();
  leave();
  send("pointerdown", rename);
  send("click", remove);
  expect(chosen).toEqual(["Delete"]);
});

test("Enter that is held counts once, and other keys as they do", () => {
  const { list } = listed();
  actOnce(list);
  const goesOn = (key: string, repeat: boolean) =>
    list.dispatchEvent(
      new KeyboardEvent("keydown", { key, repeat, cancelable: true }),
    );
  expect(goesOn("Enter", false)).toBe(true);
  expect(goesOn("Enter", true)).toBe(false);
  expect(goesOn("Tab", true)).toBe(true);
});
