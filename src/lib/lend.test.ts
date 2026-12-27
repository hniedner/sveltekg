// An element that is lent the focus, since what had it has gone.
import { expect, test } from "vitest";
import { lend } from "./focus.ts";

test.each([
  ["none", null],
  ["its own", "-1"],
])(
  "an element with %s keeps its place among the stops, also when it is lent the focus twice",
  (_, index) => {
    const element = document.body.appendChild(document.createElement("div"));
    if (index !== null) element.setAttribute("tabindex", index);
    lend(element);
    lend(element);
    expect(document.activeElement).toBe(element);
    element.blur();
    expect(element.getAttribute("tabindex")).toBe(index);
    element.remove();
  },
);

/** Whether the element, or what it is sent to, leaves the key to the browser */
const isLeft = (to: Element, key: string) =>
  to.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
// A new element on the page, among the stops where an index says so
function placed(index?: string): HTMLElement {
  const element = document.body.appendChild(document.createElement("div"));
  if (index !== undefined) element.setAttribute("tabindex", index);
  return element;
}

test("Enter and Space do nothing on an element that is lent the focus, other keys are the browser's", () => {
  const element = placed();
  lend(element);
  expect([" ", "Enter", "Tab"].map((key) => isLeft(element, key))).toEqual([
    false,
    false,
    true,
  ]);
  element.remove();
});

test("a key that is sent to something inside the element is left alone", () => {
  const element = placed();
  const inside = element.appendChild(document.createElement("span"));
  lend(element);
  expect(isLeft(inside, "Enter")).toBe(true);
  element.remove();
});

test("an element that has the focus already is left as it is", () => {
  const element = placed("0");
  element.focus();
  lend(element);
  expect(element.getAttribute("tabindex")).toBe("0");
  expect(isLeft(element, " ")).toBe(true);
  element.remove();
});

test("once the focus has left it, Space and Enter are the element's own again", () => {
  const element = placed("-1");
  lend(element);
  element.blur();
  element.focus();
  expect([isLeft(element, " "), isLeft(element, "Enter")]).toEqual([
    true,
    true,
  ]);
  element.remove();
});
