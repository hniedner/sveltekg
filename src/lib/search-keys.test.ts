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
  // Without a list they are the page's, which they scroll
  ["PageDown", "", "left to the page"],
  ["PageUp", "", "left to the page"],
  ["PageDown", "aor", "taken"],
  ["PageUp", "aor", "taken"],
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

// jsdom has no layout: a list of 100 px, at 50, whose options stand in their order, 40 px high, or 150 with a long name
function laidOut(list: HTMLElement): void {
  const heightOf = ({ textContent }: Element) =>
    textContent.includes("long") ? 150 : 40;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      if (this === list) return new DOMRect(0, 50, 100, 100);
      const options = screen.getAllByRole("option");
      const above = options.slice(0, options.indexOf(this as HTMLElement));
      const top = above.reduce((sum, option) => sum + heightOf(option), 50);
      return new DOMRect(0, top - list.scrollTop, 100, heightOf(this));
    },
  );
}
const aortas = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `${i}`,
    label: `Aorta ${i}`,
  }));

// The marked one is the fourth of six, from 120 to 160
test.each([
  ["above what is seen, is brought there", 80, 0, 0],
  ["below it, is brought there", 80, 5, 140],
  ["partly in it, is brought there", 100, 2, 80],
  ["in it, stays there", 80, 2, 80],
  ["further down, though the user had scrolled it away, is left", 0, 5, 0],
  ["further up, though the user had scrolled it away, is left", 160, 0, 160],
  ["further down, though the user had left a sliver of it, is left", 25, 5, 25],
  ["further up, though the user had left a sliver of it, is left", 155, 0, 155],
])(
  "a marked match that the data put %s, by the list alone",
  async (_, from, place, to) => {
    const many = aortas(6);
    const { rerender } = render(GraphSearch, {
      nodes: many,
      onchoose: vi.fn(),
    });
    await type("aor");
    const list = screen.getByRole("listbox");
    laidOut(list);
    for (let i = 0; i < 4; i++)
      await fireEvent.keyDown(field(), { key: "ArrowDown" });
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    list.scrollTop = from;
    const others = many.filter((node) => node !== many[3]);
    await rerender({ nodes: others.toSpliced(place, 0, many[3]) });
    const marked = screen.getByRole("option", { selected: true });
    expect(screen.getAllByRole("option").indexOf(marked)).toBe(place);
    expect(list.scrollTop).toBe(to);
    expect(scrolled).not.toHaveBeenCalled();
  },
);

test.each([
  ["another name so long that it is out of sight, is brought back", 0, 90],
  // As scrollIntoView does: its start is read first
  ["its own name higher than the list, shows its start", 1, 40],
])(
  "a marked match that keeps its place, where data make %s",
  async (_, changed, to) => {
    const nodes = aortas(3);
    const { rerender } = render(GraphSearch, { nodes, onchoose: vi.fn() });
    await type("aor");
    const list = screen.getByRole("listbox");
    laidOut(list);
    await fireEvent.keyDown(field(), { key: "ArrowDown" });
    await fireEvent.keyDown(field(), { key: "ArrowDown" });
    const long = { ...nodes[changed], label: `Aorta ${changed}, long` };
    await rerender({ nodes: nodes.with(changed, long) });
    expect(list.scrollTop).toBe(to);
  },
);

test("Show more, chosen where still more remain, leaves the list where it is", async () => {
  render(GraphSearch, { nodes: aortas(200), onchoose: vi.fn() });
  await type("aor");
  const list = screen.getByRole("listbox");
  laidOut(list);
  await fireEvent.keyDown(field(), { key: "ArrowUp" });
  list.scrollTop = 340;
  await fireEvent.keyDown(field(), { key: "Enter" });
  expect(screen.getAllByRole("option").at(-1)?.textContent).toMatch(/more/);
  expect(list.scrollTop).toBe(340);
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

const activeOption = () =>
  screen.queryByRole("option", { selected: true })?.textContent.trim();

test("the keys for pages go no further than to the ends of the list", async () => {
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type("aor");
  const press = (key: string) => fireEvent.keyDown(field(), { key });
  await press("ArrowDown");
  await press("PageDown");
  expect(activeOption()).toBe("Aortic valve");
  await press("PageDown");
  expect(activeOption()).toBe("Aortic valve");
  await press("PageUp");
  expect(activeOption()).toBe("Aorta");
});

test.each([
  ["ArrowDown", ["Aorta", "Aortic arch", "Aortic valve"]],
  ["ArrowUp", ["Aortic valve", "Aortic arch", "Aorta"]],
])("a held %s goes on through the list", async (key, walked) => {
  render(GraphSearch, { nodes, onchoose: vi.fn() });
  await type("aor");
  const seen: (string | undefined)[] = [];
  for (const repeat of [false, true, true]) {
    await fireEvent.keyDown(field(), { key, repeat });
    seen.push(activeOption());
  }
  expect(seen).toEqual(walked);
});

test("the second press of a double click chooses nothing, as what it hits may have come there with the first", async () => {
  const onchoose = vi.fn();
  render(GraphSearch, { nodes, onchoose });
  await type("aor");
  const option = screen.getByRole("option", { name: "Aortic arch" });
  for (const detail of [2, 3]) await fireEvent.click(option, { detail });
  expect(onchoose).not.toHaveBeenCalled();
  await fireEvent.click(option, { detail: 1 });
  expect(onchoose).toHaveBeenCalledOnce();
});
