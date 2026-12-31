// How large the button over the current node is, and its ring's corners: as the node is drawn.
import { expect, test } from "vitest";
import type { Drawing } from "./drawing-types.ts";
import { putButton } from "./key-button.js";

function put(
  sides?: { width: number; height: number },
  button = document.createElement("button"),
) {
  const drawing = { radius: () => 10, sides: () => sides };
  putButton(
    button,
    document.createElement("div"),
    { x: 0, y: 0 },
    {
      drawing: drawing as unknown as Drawing,
      ...{ id: "a", isScrolled: false },
    },
  );
  return button.style;
}

test("the button that goes from a box to a dot is round again", () => {
  const button = document.createElement("button");
  put({ width: 80, height: 40 }, button);
  expect(put(undefined, button).borderRadius).toBe("");
});

test("over a box it is larger than the box and has corners as the box has", () => {
  const style = put({ width: 80, height: 40 });
  expect([style.width, style.height]).toEqual(["90px", "50px"]);
  expect(style.borderRadius).toBe("8px");
});

test("over a dot it is larger than the dot, and the stylesheet's round ring stays", () => {
  const style = put();
  expect([style.width, style.height]).toEqual(["30px", "30px"]);
  expect(style.borderRadius).toBe("");
});
