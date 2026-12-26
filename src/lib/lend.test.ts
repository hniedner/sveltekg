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
