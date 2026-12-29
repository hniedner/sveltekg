// The buttons to zoom stand over the drawing or in a line under it, and may change their place while they are used.
import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { expect, test } from "vitest";
import { drawings } from "../../test/drawn-graph.ts";
import { GraphView } from "./index.ts";

const props = { nodes: [{ id: "a", label: "Heart" }], edges: [], label: "It" };

async function shown(controls: boolean | "below") {
  const stage = await drawings();
  const view = render(GraphView, { ...props, controls });
  await stage.loaded();
  stage.since();
  const to = async (now: boolean | "below") => {
    await view.rerender({ ...props, controls: now });
    await tick();
    await tick();
  };
  return { ...stage, to };
}

test.each([
  [true, "below"],
  ["below", true],
] as const)(
  "the button that has the focus has it where the buttons stand after a change from %s to %s",
  async (from, now) => {
    const { to } = await shown(from);
    screen.getByRole("button", { name: "Zoom out" }).focus();
    await to(now);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Zoom out" }),
    );
  },
);

test("where the buttons go the graph has their focus, and not nothing", async () => {
  const { to } = await shown("below");
  screen.getByRole("button", { name: "Zoom out" }).focus();
  await to(false);
  expect(document.activeElement).toBe(
    screen.getByRole("group", { name: "It" }),
  );
});

test("the drawing is told each time that something else lies over it, and only then", async () => {
  const { to, covers } = await shown("below");
  expect(covers()).toBe(0);
  await to(true);
  expect(covers()).toBe(1);
  await to(false);
  expect(covers()).toBe(2);
  await to("below");
  expect(covers()).toBe(2);
});
