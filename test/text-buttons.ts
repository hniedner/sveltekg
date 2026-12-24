// The buttons of the graph as text.
import { screen } from "@testing-library/svelte";

/** The button with this name that is no link to another node's entry, which is called by that node too */
export const ownButton = (name: string): HTMLElement | undefined =>
  screen
    .queryAllByRole("button", { name })
    .find((button) => button.closest("li li") === null);
