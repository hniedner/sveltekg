// What the search takes from the browser and what it leaves to it: keys, presses beside the options, scrolling.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { GraphSearch } from "./index.ts";

const nodes = ["Aorta", "Aortic arch", "Aortic valve"].map((label) => ({
  id: label,
  label,
}));
const field = () => screen.getByRole<HTMLInputElement>("combobox");

afterEach(() => vi.restoreAllMocks());

async function type(value: string, input = field()): Promise<void> {
  input.focus();
  await fireEvent.input(input, { target: { value } });
}

test.each([
  // To what the search stands in, as a dialog
  ["Escape", "", "left to the page"],
  ["Escape", "aor", "taken"],
  // It would send a form around the search
  ["Enter", "", "taken"],
  ["Enter", "aor", "taken"],
  // They would move the cursor in the text
  ["ArrowDown", "aor", "taken"],
  ["ArrowUp", "aor", "taken"],
  ["a", "aor", "left to the page"],
  ["Tab", "aor", "left to the page"],
])("%s with the text %j is %s", async (key, text, wanted) => {
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type(text);
  const isLeft = await fireEvent.keyDown(field(), { key });
  expect(isLeft ? "left to the page" : "taken").toBe(wanted);
});

test("a press in the list, as on its scroll bar, does not take the focus from the field", async () => {
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type("aor");
  // False when the browser is kept from what it does at a press
  expect(await fireEvent.mouseDown(screen.getByRole("listbox"))).toBe(false);
});

test("a list that was scrolled is at its top again with the next query", async () => {
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type("aor");
  const list = screen.getByRole("listbox");
  list.scrollTop = 40;
  await type("aort");
  expect(screen.getByRole("listbox")).toBe(list);
  expect(list.scrollTop).toBe(0);
});

test("an option that becomes active is brought into view, by no more than that takes", async () => {
  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type("aor");
  expect(scrolled).not.toHaveBeenCalled();
  await fireEvent.keyDown(field(), { key: "ArrowUp" });
  expect(scrolled.mock.contexts).toEqual([screen.getAllByRole("option")[2]]);
  // Any other place would scroll the page too where the option is in view
  expect(scrolled.mock.calls).toEqual([[{ block: "nearest" }]]);
});

test("in a shadow root, whose elements the document does not find, the arrows go through the options too", async () => {
  const failed = vi.fn((event: Event) => event.preventDefault());
  window.addEventListener("error", failed);
  const host = document.body.appendChild(document.createElement("div"));
  const target = document.createElement("div");
  host.attachShadow({ mode: "open" }).append(target);
  render(GraphSearch, { target, props: { nodes, onchoose: vi.fn() } });
  const input = within(target).getByRole<HTMLInputElement>("combobox");
  await type("aor", input);
  await fireEvent.keyDown(input, { key: "ArrowDown" });
  const [first] = within(target).getAllByRole("option");
  expect(first.getAttribute("aria-selected")).toBe("true");
  expect(failed).not.toHaveBeenCalled();
  window.removeEventListener("error", failed);
  host.remove();
});

test("a key that comes before the list is on the page, as from a script that types and presses at once, moves to the first option without an error", async () => {
  const failed = vi.fn((event: Event) => event.preventDefault());
  window.addEventListener("error", failed);
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  const input = field();
  input.focus();
  input.value = "aor";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
  );
  await tick();
  const [first] = screen.getAllByRole("option");
  expect(first.getAttribute("aria-selected")).toBe("true");
  expect(failed).not.toHaveBeenCalled();
  window.removeEventListener("error", failed);
});
