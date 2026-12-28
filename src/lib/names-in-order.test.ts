// Names with marks that say which way a text is read: what they do ends with the name. One that closes what it has not
// opened, or leaves something open, would turn round what stands beside it.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch, GraphView, type GraphEdge } from "./index.ts";
import { kept, written } from "./label-text.ts";

const [EMBED, POP, OVERRIDE] = ["\u202B", "\u202C", "\u202E"];
const [LEFT, FIRST, END] = ["\u2066", "\u2068", "\u2069"];

test.each([
  ["closes what it has not opened", `${END}${OVERRIDE}${LEFT}Aspirin${END}`],
  ["pops what it has not pushed", `${POP}Aspirin`],
  ["leaves a part open", `Asp${FIRST}irin`],
  ["leaves an override open", `${OVERRIDE}Aspirin`],
  ["closes them crosswise", `${FIRST}${EMBED}Asp${END}irin${POP}`],
])("a name that %s is written without such marks", (_, name) => {
  expect(written(name)).toBe("Aspirin");
  expect(kept(name)).toBe("Aspirin");
});

test.each([
  ["a part of its own", `Dose ${FIRST}\u05D0\u05D1${END} daily`],
  ["one in another", `${LEFT}a${EMBED}b${POP}c${END}`],
  ["marks without an end", "\u200Fabc\u200E \u061C"],
])("a name with %s stays as it is", (_, name) => {
  expect(written(name)).toBe(name);
  expect(kept(name)).toBe(name);
});

test("a long name whose end is cut off with a mark in it leaves nothing open", () => {
  const name = `${FIRST}${"a".repeat(1200)}${END}`;
  for (const text of [written(name), kept(name)]) expect(text).toMatch(/^a+…$/);
});

const ends = [
  { id: "a", label: `${END}${OVERRIDE}${LEFT}Aspirin${END}` },
  { id: "w", label: "Warfarin" },
];
const read = (element: Element) =>
  element.textContent.replace(/\s+/g, " ").trim();

async function found(edges: GraphEdge[], query: string, props = {}) {
  render(GraphSearch, {
    ...{ nodes: ends, edges, onchoose: vi.fn(), onchooseedge: vi.fn() },
    ...props,
  });
  const field = screen.getByRole("combobox");
  await fireEvent.input(field, { target: { value: query } });
  return screen.getAllByRole("option").map(read);
}

test("such marks in the name of a node, or in a relation, turn no found edge round", async () => {
  const type = `${END}${OVERRIDE}treats`;
  expect(await found([{ source: "a", target: "w", type }], "treats")).toEqual([
    "Aspirin → treats → Warfarin",
  ]);
});

test("nor the package's own words in the graph as text", () => {
  render(GraphView, {
    ...{ nodes: ends, label: "Drugs", selected: ["a"] },
    edges: [{ source: "a", target: "w", type: `${OVERRIDE}treats` }],
  });
  expect(document.body.textContent).toContain("Aspirin");
  expect(document.body.textContent).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
});

test("two edges whose types have the same words are told apart by the types themselves", async () => {
  const edge = (type: string) => ({ source: "w", target: "a", type });
  const typeLabels = { edge: { part_of: "part of", partOf: "part of" } };
  const options = await found([edge("part_of"), edge("partOf")], "part of", {
    typeLabels,
  });
  expect(options).toHaveLength(2);
  expect(options[0]).toContain("(part_of)");
  expect(options[1]).toContain("(partOf)");
});
