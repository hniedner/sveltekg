import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test } from "vitest";
import MenuSpreadHost from "../../test/MenuSpreadHost.svelte";

test("items that change in props that are spread leave the focus on the item that has it", async () => {
  const { component } = render(MenuSpreadHost);
  await fireEvent.keyDown(document.activeElement!, { key: "End" });
  expect(document.activeElement).toBe(
    screen.getByRole("menuitem", { name: "Cut" }),
  );
  (component as unknown as { add(label: string): void }).add("Remove");
  flushSync();
  expect(screen.getAllByRole("menuitem")).toHaveLength(4);
  expect(document.activeElement).toBe(
    screen.getByRole("menuitem", { name: "Cut" }),
  );
});
