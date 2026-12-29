// @vitest-environment node
// What a server renders of the buttons: none, for nobody would hear them yet, but the line that they are to stand in.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { GraphView } from "./index.ts";

const lines = (controls: boolean | "below") => {
  const props = { nodes: [{ id: "a", label: "A" }], edges: [], label: "It" };
  const { body } = render(GraphView, { props: { ...props, controls } });
  expect(body).not.toContain('class="skg-button"');
  return body.split("skg-below").length - 1;
};

test("a server's page keeps the line free in which the buttons are to stand, and no other", () => {
  expect(lines("below")).toBe(1);
  expect(lines(true)).toBe(0);
  expect(lines(false)).toBe(0);
});
