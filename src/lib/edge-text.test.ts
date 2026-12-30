// The edges in the graph as text: with `onedgeclick` a button for each, without it a chosen one says so in words. In
// jsdom there is no drawing, so the text is open. The server's page: edge-text-server.test.ts
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte";
import { tick } from "svelte";
import { expect, test, vi } from "vitest";
import { GraphView } from "./index.ts";

const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
  { id: "c", label: "Chest" },
];
const isA = { id: "is", source: "a", target: "b" };
const partOf = { id: "part", source: "a", target: "c", label: "part of" };
const typed = { id: "drains", source: "b", target: "c", type: "drains" };
const edges = [isA, partOf, typed];

async function open(props: object = {}) {
  const view = render(GraphView, {
    ...{ nodes, edges, label: "Anatomy" },
    typeLabels: { edge: { drains: "drains into" } },
    ...props,
  });
  await waitFor(() => expect(entries()).toHaveLength(3));
  return view;
}
const entries = () => [...document.querySelectorAll<HTMLElement>(".skg-item")];
const button = (name: string) => screen.getByRole("button", { name });
const HEART_CHEST = "Heart, part of, Chest";

test("with onedgeclick each edge has one button, in the entry of its source, named by the whole statement", async () => {
  await open({ onedgeclick: () => undefined });
  const [heart, organ, chest] = entries();
  const inEntry = (entry: HTMLElement, name: string) =>
    within(entry).queryAllByRole("button", { name }).length;
  // Without a relation the statement is its two names
  expect(inEntry(heart, "Heart, Organ")).toBe(1);
  expect(inEntry(heart, HEART_CHEST)).toBe(1);
  expect(inEntry(organ, "Organ, drains into, Chest")).toBe(1);
  // Not at the other end, where the edge is read too
  expect(inEntry(organ, "Heart, Organ")).toBe(0);
  expect(inEntry(chest, HEART_CHEST)).toBe(0);
  expect(screen.getAllByRole("button", { name: /, / })).toHaveLength(3);
});

test("the button stands after the name of the edge's target", async () => {
  await open({ onedgeclick: () => undefined });
  const [heart] = entries();
  const link = within(heart).getByRole("button", { name: "Chest" });
  const own = within(heart).getByRole("button", { name: HEART_CHEST });
  const place = link.compareDocumentPosition(own);
  expect(place & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("the statement is in the application's words", async () => {
  const edge = vi.fn(
    (source: string, relation: string | undefined, target: string) =>
      `${source} > ${relation ?? "-"} > ${target}`,
  );
  await open({ onedgeclick: () => undefined, messages: { edge } });
  expect(button("Heart > part of > Chest")).toBeDefined();
  expect(button("Heart > - > Organ")).toBeDefined();
});

test.each([
  [{}, false],
  [{ ctrlKey: true }, true],
])(
  "an edge's button hands out the application's own edge, clicked with %j",
  async (keys, additive) => {
    const onedgeclick = vi.fn();
    await open({ onedgeclick });
    await fireEvent.click(button(HEART_CHEST), keys);
    expect(onedgeclick.mock.calls).toHaveLength(1);
    expect(onedgeclick.mock.calls[0][0]).toBe(partOf);
    expect(onedgeclick.mock.calls[0][1]).toEqual({ additive });
  },
);

test("two edges that differ in their id alone have a button each, which hands out its own", async () => {
  const twins = [partOf, { ...partOf, id: "again" }];
  const onedgeclick = vi.fn();
  await open({ edges: twins, onedgeclick });
  const all = screen.getAllByRole("button", { name: HEART_CHEST });
  expect(all).toHaveLength(2);
  for (const one of all) await fireEvent.click(one);
  expect(onedgeclick.mock.calls.map(([edge]) => edge as object)).toEqual(twins);
  expect(onedgeclick.mock.calls[1][0]).toBe(twins[1]);
});

test("with an edge its button goes, and the key that follows does not press that of another edge to the same node", async () => {
  const twins = ["p1", "p2", "p3"].map((id) => ({ ...partOf, id }));
  const onedgeclick = vi.fn();
  const { rerender } = await open({ edges: twins, onedgeclick });
  const all = () => screen.getAllByRole("button", { name: HEART_CHEST });
  const [first, second] = all();
  first.focus();
  await rerender({ edges: twins.slice(1) } as object);
  await tick();
  expect(all()).toHaveLength(2);
  expect(all()[0]).toBe(second);
  expect(all()).not.toContain(document.activeElement);
  expect(document.activeElement).not.toBe(document.body);
  // One before it goes: the button stays, and the focus on it
  second.focus();
  await rerender({ edges: [twins[1]] } as object);
  expect(document.activeElement).toBe(second);
});

test("where selectedEdges is given each button says whether its edge is chosen, and without it none does", async () => {
  const onedgeclick = () => undefined;
  const { rerender } = await open({ onedgeclick });
  const pressed = () =>
    ["Heart, Organ", HEART_CHEST].map((name) =>
      button(name).getAttribute("aria-pressed"),
    );
  expect(pressed()).toEqual([null, null]);
  await rerender({ selectedEdges: ["part", "nobody"] } as object);
  expect(pressed()).toEqual(["false", "true"]);
});

test("without onedgeclick the entry of a chosen edge's source says in the application's words that it is selected", async () => {
  await open({
    selectedEdges: ["part"],
    messages: { selected: (what: string) => `CHOSEN[${what}]` },
  });
  const [heart, organ] = entries();
  expect(heart.textContent).toMatch(/CHOSEN\[[^\]]*Chest[^\]]*\]/);
  expect(heart.textContent).not.toMatch(/CHOSEN\[[^\]]*Organ/);
  expect(organ.textContent).not.toContain("CHOSEN");
});

// A guard: who does not listen to clicks on edges has the text as it was
test("without onedgeclick there is no button for an edge", async () => {
  await open({ selectedEdges: ["part"] });
  expect(screen.queryAllByRole("button", { name: /, / })).toEqual([]);
});

test("the buttons of the edges make a text long", async () => {
  // Two links for each edge: 16 stops without the edges' own buttons, 24 with them
  const many = Array.from({ length: 8 }, (_, i) => ({
    ...partOf,
    id: `${i}`,
  }));
  const toEnd = () =>
    screen.queryByRole("button", { name: "To the end of the text" });
  const { rerender } = await open({ edges: many });
  expect(toEnd()).toBeNull();
  await rerender({ onedgeclick: () => undefined } as object);
  expect(toEnd()).not.toBeNull();
});
