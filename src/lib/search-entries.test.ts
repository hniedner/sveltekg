// How the entries of a search read and are told apart: the ids and types beside them, the parts of an edge, what the
// field then says, and the two entries that show more.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch, type GraphEdge, type GraphNode } from "./index.ts";

const node = (id: string, label: string): GraphNode => ({ id, label });

const field = () => screen.getByRole<HTMLInputElement>("combobox");
const read = (element: Element) =>
  element.textContent.replace(/[→←]/g, " ").replace(/\s+/g, " ").trim();
const options = () => screen.queryAllByRole("option").map(read);
const press = (key: string) => fireEvent.keyDown(field(), { key });

async function type(value: string): Promise<void> {
  field().focus();
  await fireEvent.input(field(), { target: { value } });
}

function open(nodes: GraphNode[], edges?: GraphEdge[], limit?: number) {
  return render(GraphSearch, {
    ...{ nodes, edges, limit, onchoose: vi.fn() },
    ...(edges ? { onchooseedge: vi.fn() } : {}),
  });
}

test("edges whose words run together alike, though their parts differ, are not told apart by ids", async () => {
  open(
    [node("a", "Lung"), node("b", "Lungs"), node("h", "Heart")],
    [
      { source: "a", target: "h", label: "sends to" },
      { source: "b", target: "h", label: "ends to" },
    ],
  );
  await type("ends to");
  expect(options()).toEqual(["Lungs ends to Heart", "Lung sends to Heart"]);
});

test("a node without a name, which is its id, does not have the id beside it again where another reads the same", async () => {
  open([node("n7", "x1"), node("x1", "")]);
  await type("x1");
  expect(options()).toEqual(["x1 (n7)", "x1"]);
});

const bare = () =>
  open(
    [node("mv", "Mitral valve"), node("h", "Heart")],
    [{ source: "mv", target: "h" }],
  );

test("an edge without a relation has one arrow between its two nodes", async () => {
  bare();
  await type("valve he");
  const option = screen.getByRole("option");
  expect(option.querySelectorAll("[aria-hidden]")).toHaveLength(1);
  expect(
    [...option.querySelectorAll("bdi")].map((part) => part.textContent),
  ).toEqual(["Mitral valve", "Heart"]);
});

test("the arrows of an edge stand clear of the words at both sides", async () => {
  open(
    [node("mv", "Mitral valve"), node("h", "Heart")],
    [{ source: "mv", target: "h", label: "part of" }],
  );
  await type("part of");
  const written = screen.getByRole("option").textContent.trim();
  expect(written.replace(/\s+/g, " ")).toBe("Mitral valve → part of → Heart");
});

test("once an edge without a relation is chosen, the field says the names of its two nodes", async () => {
  bare();
  await type("valve he");
  await press("Enter");
  expect(field().value).toBe("Mitral valve Heart");
});

// Twelve of each kind, so that both end with an entry that shows more
const many = () =>
  Array.from({ length: 12 }, (_, i) => node(`c${i}`, `Cell ${i}`));
const links = many().map(({ id }) => ({
  source: "c0",
  target: id,
  label: "cell link",
}));

test("the entry of the edges that shows more is its own: the arrow marks it, and Enter shows more edges", async () => {
  open(many(), links);
  await type("cell");
  await press("ArrowUp");
  const all = screen.getAllByRole("option");
  expect(field().getAttribute("aria-activedescendant")).toBe(all.at(-1)!.id);
  await press("Enter");
  const shown = (name: string) =>
    within(screen.getByRole("group", { name })).getAllByRole("option");
  expect(shown("Edges")).toHaveLength(12);
  expect(shown("Nodes")).toHaveLength(6);
});

test("with a limit of 0 no edge is listed either", async () => {
  open(many(), links, 0);
  await type("cell");
  expect(options()).toEqual([]);
});

test("a limit that drops to 0 while the user is in the list leaves what is in it", async () => {
  const { rerender } = open(many(), links);
  await type("cell");
  await press("ArrowDown");
  const before = options();
  await rerender({ limit: 0 });
  expect(options()).toEqual(before);
});

test.each([
  ["with a type", "holds", ["Lung joins Heart (holds)(l)(h)"]],
  ["without one", undefined, ["Lung joins Heart (l)(h)"]],
])(
  "edges %s that nothing tells apart have what they have beside them once",
  async (_, kind, [line]) => {
    const edge = { source: "l", target: "h", ...(kind ? { type: kind } : {}) };
    open(
      [node("l", "Lung"), node("h", "Heart")],
      // The second has a character that nobody sees
      [
        { ...edge, label: "joins" },
        { ...edge, label: "joins\u200b" },
      ],
    );
    await type("joins");
    const seen = options().map((text) => text.replace("\u200b", ""));
    expect(seen).toEqual([line, line]);
  },
);

test("the marked option alone has the class of the marked one, by which a page styles it", async () => {
  open([node("a", "Lung"), node("b", "Lungs")]);
  await type("lung");
  await press("ArrowDown");
  expect(
    screen.getAllByRole("option").map(({ classList }) => [...classList]),
  ).toEqual([
    expect.arrayContaining(["skg-option", "skg-active"]),
    expect.not.arrayContaining(["skg-active"]),
  ]);
  expect(document.querySelectorAll("li.skg-option")).toHaveLength(2);
});
