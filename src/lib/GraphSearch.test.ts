// The search on its own. With a graph, a real pointer and a real form it is site/browser/search.spec.ts.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { unusable } from "../../test/unusable-words.ts";
import { GraphSearch, type GraphNode } from "./index.ts";
import { DEFAULT_SEARCH_MESSAGES } from "./messages.ts";

const node = (label: string, id = label.toLowerCase()): GraphNode => ({
  id,
  label,
});
const nodes = [
  node("Aorta"),
  node("Aortic arch"),
  node("Aortic valve"),
  node("Liver"),
];

const field = (name = "Find a node") =>
  screen.getByRole<HTMLInputElement>("combobox", { name });
const options = () =>
  screen.queryAllByRole("option").map((option) => option.textContent.trim());
const said = () => screen.getByRole("status").textContent.trim();
const expanded = () => field().getAttribute("aria-expanded");
// The option the field points to, which is the one marked as selected
function active(input = field()): string | null {
  const id = input.getAttribute("aria-activedescendant");
  const marked = screen
    .queryAllByRole("option", { selected: true })
    .map((option) => option.id);
  expect(marked).toEqual(id ? [id] : []);
  return id ? document.getElementById(id)!.textContent.trim() : null;
}

async function type(value: string, input = field()): Promise<void> {
  input.focus();
  await fireEvent.input(input, { target: { value } });
}
const press = (key: string) => fireEvent.keyDown(field(), { key });

function open(props: Partial<{ nodes: GraphNode[]; limit: number }> = {}) {
  const onchoose = vi.fn<(node: GraphNode) => void>();
  const view = render(GraphSearch, { nodes, onchoose, ...props });
  return { onchoose, ...view };
}

function closed(value: string): void {
  expect(expanded()).toBe("false");
  expect(options()).toEqual([]);
  expect(active()).toBeNull();
  expect(field().value).toBe(value);
}

test("a labelled combobox, closed at first; typing opens a list of the matches, which it controls, with none active", async () => {
  open();
  // By the label element, which shows the words
  expect(screen.getByLabelText("Find a node", { selector: "input" })).toBe(
    field(),
  );
  expect(field().getAttribute("aria-autocomplete")).toBe("list");
  closed("");
  expect(said()).toBe("");
  await type("aor");
  expect(expanded()).toBe("true");
  const list = screen.getByRole("listbox");
  expect(field().getAttribute("aria-controls")).toBe(list.id);
  expect(options()).toEqual(["Aorta", "Aortic arch", "Aortic valve"]);
  expect(active()).toBeNull();
});

test("Down and Up move through the options and wrap around, the focus staying in the field", async () => {
  open();
  await type("aor");
  const walk = async (key: string, times: number) => {
    const at: (string | null)[] = [];
    for (let time = 0; time < times; time += 1) {
      await press(key);
      at.push(active());
    }
    return at;
  };
  expect(await walk("ArrowDown", 4)).toEqual([
    "Aorta",
    "Aortic arch",
    "Aortic valve",
    "Aorta",
  ]);
  expect(await walk("ArrowUp", 2)).toEqual(["Aortic valve", "Aortic arch"]);
  expect(document.activeElement).toBe(field());
});

test("Up with none active goes to the last option", async () => {
  open();
  await type("aor");
  await press("ArrowUp");
  expect(active()).toBe("Aortic valve");
});

test("another query or other data leave no option active, and Enter does not choose the one that was", async () => {
  const { onchoose, rerender } = open();
  await type("aor");
  await press("ArrowDown");
  await press("ArrowDown");
  await type("aort");
  expect(active()).toBeNull();
  await press("ArrowDown");
  await rerender({ nodes: [node("Aortic root"), node("Aortic sinus")] });
  expect(options()).toEqual(["Aortic root", "Aortic sinus"]);
  expect(active()).toBeNull();
  await press("Enter");
  expect(onchoose).not.toHaveBeenCalled();
});

test("Enter chooses the active option: the application's own node, whose label the field then shows, and the list closes", async () => {
  const { onchoose } = open();
  await type("aor");
  await press("ArrowDown");
  await press("ArrowDown");
  await press("Enter");
  expect(onchoose).toHaveBeenCalledOnce();
  expect(onchoose.mock.calls[0][0]).toBe(nodes[1]);
  closed("Aortic arch");

  // And again, with the next query
  await type("liv");
  expect(expanded()).toBe("true");
  await press("Enter");
  expect(onchoose).toHaveBeenCalledTimes(2);
  expect(onchoose.mock.calls[1][0]).toBe(nodes[3]);
  closed("Liver");
});

test.each([
  ["several matches", "aor"],
  ["no match", "spleen"],
  ["an empty field", ""],
])("with %s and no option active, Enter chooses nothing", async (_, query) => {
  const { onchoose } = open();
  await type(query);
  await press("Enter");
  expect(onchoose).not.toHaveBeenCalled();
  expect(field().value).toBe(query);
});

test("a press on an option chooses it, once", async () => {
  const { onchoose } = open();
  await type("aor");
  const option = screen.getByRole("option", { name: "Aortic valve" });
  await fireEvent.pointerDown(option);
  await fireEvent.mouseDown(option);
  await fireEvent.pointerUp(option);
  await fireEvent.mouseUp(option);
  await fireEvent.click(option);
  expect(onchoose).toHaveBeenCalledOnce();
  expect(onchoose.mock.calls[0][0]).toBe(nodes[2]);
  closed("Aortic valve");
});

test("Escape closes the list and keeps the text, a second one empties the field, and nothing is chosen", async () => {
  const { onchoose } = open();
  await type("aor");
  await press("ArrowDown");
  await press("Escape");
  closed("aor");
  await press("Escape");
  closed("");
  expect(onchoose).not.toHaveBeenCalled();
});

test("the list closes when the focus leaves the field, and keeps the text", async () => {
  const { onchoose } = open();
  const other = document.body.appendChild(document.createElement("button"));
  await type("aor");
  await press("ArrowDown");
  other.focus();
  await vi.waitFor(() => closed("aor"));
  expect(onchoose).not.toHaveBeenCalled();
  other.remove();
});

test("an option shows the id too only where another shown match has the same label", async () => {
  open({
    nodes: [
      node("Valve", "v-mitral"),
      node("Valve", "v-aortic"),
      node("Valve leaflet", "v-leaf"),
      // The second of this label is past the limit
      node("Valve ring", "v-ring"),
      node("Valve ring", "v-other"),
    ],
    limit: 4,
  });
  await type("valve");
  const [mitral, aortic, leaflet, ring] = options();
  expect(mitral).toMatch(/^Valve\W*v-mitral\W*$/);
  expect(aortic).toMatch(/^Valve\W*v-aortic\W*$/);
  expect(leaflet).toBe("Valve leaflet");
  expect(ring).toBe("Valve ring");
});

test("how many there are is announced politely, and when there are more than are shown it says so", async () => {
  open({ limit: 2 });
  // There before it has anything to say, or a screen reader may not hear the first
  const status = screen.getByRole("status");
  expect(status.getAttribute("aria-live") ?? "polite").toBe("polite");
  await type("aor");
  expect(options()).toHaveLength(3);
  expect(options()[2]).toBe("Show 1 more");
  // Both numbers, in the component's own words
  expect(said()).toMatch(/\b2\b.*\b3\b/);
  await type("liv");
  expect(said()).toMatch(/\b1\b/);
  await type("spleen");
  expect(said()).toBe("No node found");
  closed("spleen");
  await type(" ");
  expect(said()).toBe("");
  expect(screen.getByRole("status")).toBe(status);
});

test("ten are shown by default", async () => {
  open({ nodes: Array.from({ length: 12 }, (_, i) => node(`Cell ${i}`)) });
  await type("cell");
  expect(options()).toHaveLength(11);
  expect(options()[10]).toBe("Show 2 more");
});

// Some of the component's words
type Words = {
  label?: string;
  count?: (shown: number, total: number) => string;
  none?: string;
};
test.each<[string, Words]>([
  ["label", { label: "Knoten suchen" }],
  ["count", { count: (shown: number, total: number) => `${shown}/${total}` }],
  ["none", { none: "Nichts" }],
])("the application replaces the %s on its own", async (_, messages) => {
  render(GraphSearch, { nodes, onchoose: vi.fn(), limit: 2, messages });
  const input = field(messages.label ?? "Find a node");
  await type("aor", input);
  if (messages.count) expect(said()).toBe("2/3");
  else expect(said()).toMatch(/\b2\b.*\b3\b/);
  await type("spleen", input);
  expect(said()).toBe(messages.none ?? "No node found");
});

test.each(unusable(DEFAULT_SEARCH_MESSAGES))(
  "%s leave the search its own name and what it announces",
  async (_, messages) => {
    render(GraphSearch, { nodes, onchoose: vi.fn(), limit: 2, messages });
    const input = screen.getByRole<HTMLInputElement>("combobox");
    expect(input.labels?.[0].textContent).toBe("Find a node");
    await type("aor", input);
    expect(screen.getByRole("listbox").getAttribute("aria-label")).toBe(
      "Find a node",
    );
    expect(said()).toBe("2 of 3 nodes shown");
    await type("spleen", input);
    expect(said()).toBe("No node found");
  },
);

test("two searches on a page each have their own list and options", async () => {
  render(GraphSearch, {
    nodes,
    onchoose: vi.fn(),
    messages: { label: "From" },
  });
  render(GraphSearch, { nodes, onchoose: vi.fn(), messages: { label: "To" } });
  const controls: string[] = [];
  for (const name of ["From", "To"]) {
    const input = field(name);
    await type("aor", input);
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    const list = document.getElementById(input.getAttribute("aria-controls")!)!;
    const option = document.getElementById(
      input.getAttribute("aria-activedescendant")!,
    )!;
    expect(list.contains(option)).toBe(true);
    controls.push(list.id);
  }
  expect(new Set(controls).size).toBe(2);
});

test("two nodes with one id, as unchecked data may have, break nothing", async () => {
  const twins = [node("Aorta", "a"), node("Aortic arch", "a")];
  const { onchoose } = open({ nodes: twins });
  await type("aor");
  expect(options()).toHaveLength(1);
  await press("ArrowDown");
  await press("Enter");
  expect(onchoose.mock.calls[0][0]).toBe(twins[0]);
});

test("every class of the search is the package's, and no element has a style attribute", async () => {
  const { container } = open();
  await type("aor");
  await press("ArrowDown");
  const classes = [...container.querySelectorAll("[class]")].flatMap(
    (element) => [...element.classList],
  );
  expect(classes).not.toEqual([]);
  expect(classes.filter((name) => !/^skg(-|$)/.test(name))).toEqual([]);
  expect(container.querySelectorAll("[style]")).toHaveLength(0);
});

test.each(["shiftKey", "ctrlKey", "metaKey", "altKey"])(
  "with %s held the keys are the browser's, as to select or to go to the start",
  async (held) => {
    const { onchoose } = open();
    await type("aor");
    await press("ArrowDown");
    for (const key of ["ArrowUp", "ArrowDown", "Enter", "Escape"]) {
      // False when it was taken from the browser
      expect(await fireEvent.keyDown(field(), { key, [held]: true })).toBe(
        true,
      );
    }
    expect(active()).toBe("Aorta");
    expect(onchoose).not.toHaveBeenCalled();
  },
);

test.each([
  ["while a text is composed", { isComposing: true }],
  // Safari ends the composition first, and then tells of its key by this code alone
  ["that ends a composition in Safari", { keyCode: 229 }],
])("the Enter %s chooses nothing", async (_, how) => {
  const { onchoose } = open();
  await type("liv");
  await fireEvent.keyDown(field(), { key: "Enter", ...how });
  expect(onchoose).not.toHaveBeenCalled();
  expect(options()).toEqual(["Liver"]);
});

test("with a limit of 0 it does not say that there are none", async () => {
  open({ limit: 0 });
  await type("aor");
  expect(said()).toMatch(/\b0\b.*\b3\b/);
});

test("a node whose label is a number, as unchecked data may have, can be chosen, and the field goes on", async () => {
  open({ nodes: [{ id: "a", label: 2107 as unknown as string }] });
  await type("210");
  await press("Enter");
  closed("2107");
  await press("ArrowDown");
  expect(options()).toEqual(["2107"]);
  expect(said()).toMatch(/\b1\b/);
});
