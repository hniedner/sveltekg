// The two switches of the search, "Exact" and "Case sensitive". A real browser is site/browser/search-switches.spec.ts.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { unusable } from "../../test/unusable-words.ts";
import { GraphSearch, type GraphEdge, type GraphNode } from "./index.ts";

const node = (id: string, label: string): GraphNode => ({ id, label });
const edge = (
  source: string,
  target: string,
  label?: string,
  type?: string,
): GraphEdge => ({ source, target, label, type });

// "é" in one character, and as "e" with its accent after it
const ONE = "\u00e9";
const TWO = "e\u0301";

const field = () => screen.getByRole<HTMLInputElement>("combobox");
const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name });
const read = (element: Element) =>
  element.textContent.replace(/[→←]/g, " ").replace(/\s+/g, " ").trim();
const options = () => screen.queryAllByRole("option").map(read);
const active = () => {
  const id = field().getAttribute("aria-activedescendant");
  return id ? read(document.getElementById(id)!) : null;
};
const said = () => screen.getByRole("status").textContent.trim();
const press = (key: string) => fireEvent.keyDown(field(), { key });
const turn = async (...names: string[]) => {
  for (const name of names) await fireEvent.click(box(name));
};

async function type(value: string): Promise<void> {
  field().focus();
  await fireEvent.input(field(), { target: { value } });
}

function open(props: Record<string, unknown>) {
  const onchoose = vi.fn<(node: GraphNode) => void>();
  const onchooseedge = vi.fn<(edge: GraphEdge) => void>();
  const view = render(GraphSearch, {
    ...{ nodes: [], onchoose, switches: true },
    ...(props.edges ? { onchooseedge } : {}),
    ...props,
  });
  return { onchoose, onchooseedge, ...view };
}

const hearts = {
  nodes: [
    node("h", "Heart"),
    node("hv", "Heart valve"),
    node("c", `Caf${ONE}`),
    node("cl", `Caf${ONE} au lait`),
    node("mv", "Mitral valve"),
  ],
  edges: [
    edge("mv", "h", "part of"),
    edge("hv", "h", "part of speech"),
    edge("c", "h", undefined, "po"),
  ],
  typeLabels: { edge: { po: "belongs to" } },
};
const PART = "Mitral valve part of Heart";
const BELONGS = `Caf${ONE} belongs to Heart`;

test("without switches there is no checkbox and none of their words", () => {
  open({ nodes: hearts.nodes, switches: undefined });
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByText(/exact|case sensitive/i)).toBeNull();
});

test("with switches two checkboxes stand after the field, both off, and the search finds as before", async () => {
  open(hearts);
  const boxes = screen.getAllByRole("checkbox");
  expect(boxes).toEqual([box("Exact"), box("Case sensitive")]);
  expect(boxes.map((one) => (one as HTMLInputElement).checked)).toEqual([
    false,
    false,
  ]);
  for (const one of boxes)
    expect(field().compareDocumentPosition(one)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  await type("  CAFE ");
  expect(options()).toEqual([`Caf${ONE}`, `Caf${ONE} au lait`]);
});

test.each<[string, string, string[]]>([
  [
    "a node by its whole label, whatever case, accents and spaces around",
    "  CAFE ",
    [`Caf${ONE}`],
  ],
  ["a node by its whole id", "HV", ["Heart valve"]],
  ["an edge by its whole label, not one that says more", "part of", [PART]],
  ["an edge by the whole words for its type", "Belongs To", [BELONGS]],
  ["nothing by a part of a label", "valv", []],
  ["nothing by a piece of a line across an edge", "valve part of", []],
  ["nothing by a whole line across an edge", "mitral valve part of heart", []],
])('"Exact" finds %s', async (_, query, found) => {
  open(hearts);
  await turn("Exact");
  await type(query);
  expect(options()).toEqual(found);
});

const cased = {
  nodes: [
    node("AB-1", "Heart"),
    node("c", `Caf${ONE}`),
    node("d", `D${TWO}ja`),
    node("mv", "Mitral valve"),
  ],
  edges: [edge("mv", "AB-1", "part of")],
};
const LINE = "Mitral valve part of Heart";

test.each<[string, string, string[]]>([
  ["a label as typed, spaces around not counting", "  Hear ", ["Heart"]],
  ["nothing in other small and capital letters", "hear", []],
  ["a part of an id as typed", "AB-", ["Heart"]],
  ["nothing by an id in small letters", "ab-", []],
  ["nothing by a letter without its accent", "Cafe", []],
  ["nothing by a letter without the accent that is stored beside it", "De", []],
  ["a letter of one character by the same of two", `Caf${TWO}`, [`Caf${ONE}`]],
  ["a letter of two characters by the same of one", `D${ONE}j`, [`D${TWO}ja`]],
  ["an edge by a piece of its line across", "of Heart", [LINE]],
  ["nothing across a line in other letters", "of heart", []],
  ["no edge by the name of a node alone", "Mitral", ["Mitral valve"]],
])('"Case sensitive" finds %s', async (_, query, found) => {
  open(cased);
  await turn("Case sensitive");
  await type(query);
  expect(options()).toEqual(found);
});

test('"Case sensitive" does not find a letter without its accent where no single character has both', async () => {
  // A small g with a tilde, which Unicode has in two characters alone
  const accented = "g\u0303uarani";
  open({
    nodes: [node("a", accented), node("b", "a guarani"), node("c", "mg")],
    edges: [edge("b", "c", accented), edge("c", "b", "is", "of")],
  });
  await turn("Case sensitive");
  await type("g");
  expect(options().slice(0, 2)).toEqual(["a guarani", "mg"]);
  expect(options()).not.toContain(accented);
  await type("g\u0303");
  expect(options()[0]).toBe(accented);
  // In the middle of a word it is, for the accent before it is of a letter
  await type("u");
  expect(options().slice(0, 2)).toEqual([accented, "a guarani"]);
});

test('"Case sensitive" takes an accent for a part of its letter, where words begin', async () => {
  open({ nodes: [node("a", "g\u0303uarani"), node("b", "in use")] });
  await turn("Case sensitive");
  await type("u");
  expect(options()).toEqual(["in use", "g\u0303uarani"]);
});

test("with switches a phone does not make the first letter a capital", () => {
  open(hearts);
  expect(field().getAttribute("autocapitalize")).toBe("none");
});

test("a search whose switches are taken away finds as usual again", async () => {
  const { rerender } = open(hearts);
  await turn("Exact", "Case sensitive");
  await type("heart");
  expect(options()).toEqual([]);
  await rerender({ switches: false });
  expect(options()).toEqual(["Heart", "Heart valve"]);
});

test('"Case sensitive" puts the best first by the letters as typed', async () => {
  open({ nodes: [node("a", "heart of Heart"), node("b", "Heart block")] });
  await turn("Case sensitive");
  await type("Heart");
  expect(options()).toEqual(["Heart block", "heart of Heart"]);
});

test.each<[string, string, string[]]>([
  ["the whole label as typed", ` Caf${TWO} `, [`Caf${ONE}`]],
  ["no label in other letters", `caf${ONE}`, []],
  ["no label by a part of it", "Hear", []],
  ["a whole id as typed", "AB-1", ["Heart"]],
  ["no id in other letters", "ab-1", []],
  ["an edge by its whole label", "part of", [LINE]],
  ["no edge by its label in other letters", "Part of", []],
])("with both switches on it finds %s", async (_, query, found) => {
  open(cased);
  await turn("Exact", "Case sensitive");
  await type(query);
  expect(options()).toEqual(found);
});

test.each([
  ["Exact", "heart valve"],
  ["Case sensitive", "Heart valve"],
])(
  '"%s" finds a label that looks like the query, with characters in it that nobody sees',
  async (name, query) => {
    // A zero-width space, a soft hyphen and a mark for the direction, as in text copied from a page
    open({ nodes: [node("hv", "Heart\u200b val\u00adve\u200e")] });
    await turn(name);
    await type(query);
    expect(options()).toHaveLength(1);
  },
);

test("a switch turned shows what is found now, says it, and none stays active", async () => {
  const { onchoose } = open({
    nodes: [node("a", "Heart valve"), node("b", "Heart")],
  });
  await type("heart");
  await press("ArrowDown");
  await press("ArrowDown");
  expect(active()).toBe("Heart");
  await turn("Case sensitive");
  expect(options()).toEqual([]);
  expect(said()).toBe("No node found");
  await turn("Case sensitive");
  expect(options()).toEqual(["Heart valve", "Heart"]);
  expect(said()).toBe("2 nodes found");
  expect(active()).toBeNull();
  await press("Enter");
  expect(onchoose).not.toHaveBeenCalled();
});

test("a switch turned shows ten matches again, after more were shown", async () => {
  const nodes = Array.from({ length: 30 }, (_, i) =>
    node(`c${i}`, `Cell ${i}`),
  );
  open({ nodes });
  await type("Cell");
  await press("ArrowUp");
  await press("Enter");
  expect(options()).toHaveLength(30);
  await turn("Case sensitive");
  expect(options()).toHaveLength(11);
  expect(options().at(-1)).toBe("Show 20 more");
});

test("after a switch is turned, Enter takes the match that is now the only one", async () => {
  const nodes = [node("a", "Liver"), node("b", "liver lobe")];
  const { onchoose } = open({ nodes });
  await type("liver");
  await turn("Exact");
  expect(options()).toEqual(["Liver"]);
  await turn("Exact", "Case sensitive");
  expect(options()).toEqual(["liver lobe"]);
  await press("Enter");
  expect(onchoose.mock.calls).toEqual([[nodes[1]]]);
});

test("a switch turned with an empty field opens nothing, and holds for what is typed next", async () => {
  open(hearts);
  field().focus();
  await turn("Exact");
  expect(box("Exact").checked).toBe(true);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(said()).toBe("");
  await type("heart");
  expect(options()).toEqual(["Heart"]);
});

test("a switch turned while it has the focus opens nothing; back in the field an arrow key lists what is found now", async () => {
  open(hearts);
  await type("heart");
  box("Exact").focus();
  await turn("Exact");
  expect(screen.queryByRole("listbox")).toBeNull();
  field().focus();
  await press("ArrowDown");
  expect(options()).toEqual(["Heart"]);
});

test("a letter typed and a switch turned each read every field of the data once at most", async () => {
  let reads = 0;
  const counted = <Record extends object>(record: Record): Record =>
    new Proxy(record, {
      get: (of, key) => {
        reads += 1;
        return Reflect.get(of, key);
      },
    });
  open({
    nodes: hearts.nodes.map(counted),
    edges: hearts.edges.map(counted),
  });
  // id, label and type of a node; the ends, label and type of an edge
  const once = 3 * hearts.nodes.length + 4 * hearts.edges.length;
  await turn("Exact", "Case sensitive");
  field().focus();
  reads = 0;
  await fireEvent.input(field(), { target: { value: "Heart" } });
  expect(options()).toEqual(["Heart"]);
  expect(reads).toBeLessThanOrEqual(once);
  reads = 0;
  await turn("Exact");
  expect(options().length).toBeGreaterThan(1);
  expect(reads).toBeLessThanOrEqual(once);
});

test("the application replaces the words of the switches, each on its own", () => {
  open({ messages: { exact: "Genau" } });
  expect(screen.getAllByRole("checkbox")).toEqual([
    box("Genau"),
    box("Case sensitive"),
  ]);
});

test("the word for case can be replaced without the other", () => {
  open({ messages: { caseSensitive: "Schreibweise" } });
  expect(screen.getAllByRole("checkbox")).toEqual([
    box("Exact"),
    box("Schreibweise"),
  ]);
});

test.each(unusable({ exact: "Exact", caseSensitive: "Case sensitive" }))(
  "%s leave the switches their own words",
  (_, messages) => {
    open({ messages });
    expect(screen.getAllByRole("checkbox")).toEqual([
      box("Exact"),
      box("Case sensitive"),
    ]);
  },
);
