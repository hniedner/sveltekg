// What a record, an option or a list says is told once, and what differs stays two however long it is alike.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { long, ring } from "../../test/long-texts.ts";
import { edgeKeys, usableData } from "./data.ts";
import {
  GraphLayoutChooser,
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type DataIssue,
  type GraphNode,
} from "./index.ts";
import { layOut } from "./layout/layout.ts";
import { apart } from "./layout/ranks/seats.ts";
import { own } from "./own.ts";
import { optionsOf } from "./stage.ts";
import { graphAsText } from "./text.ts";
import { textOfType, viewWords } from "./type-labels.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const HEART = { id: "a", label: "Heart" };
const AORTA = { id: "b", label: "Aorta" };

test("two edges whose labels differ only after letter 1,000 are two in the text and in the drawing", async () => {
  const edges = ["1", "2"].map((end) => ({
    ...{ source: "a", target: "b" },
    label: long("r", 1200) + end,
  }));
  const data = usableData([HEART, AORTA], edges);
  expect(graphAsText(data)[0].leaving).toHaveLength(2);
  const drawn = await drawnGraph({ nodes: [HEART, AORTA], edges });
  expect(drawn.styled().edges).toHaveLength(2);
});

test("an object that is listed several times is told once", () => {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const stray = { source: "a", target: "nowhere" };
  render(GraphView, {
    nodes: [HEART, HEART, HEART],
    edges: [stray, stray, stray],
    ...{ label: "Anatomy", ondataissue },
  });
  expect(ondataissue.mock.calls).toEqual([
    [{ kind: "duplicate-node", node: HEART }],
    [{ kind: "dangling-edge", edge: stray }],
  ]);
});

test("a type that is false is none, as an empty one", () => {
  const [node] = usableData([{ ...HEART, type: false } as never], []).nodes;
  const words = viewWords(undefined, undefined);
  expect(words.node(node.label, node.type)).toBe("Heart");
  expect(textOfType(undefined, "")).toBe("");
});

test("an option is read once, and a layout of the application's own gets the application's object", () => {
  const read = vi.fn(() => "LR" as const);
  const given = {
    get direction() {
      return read();
    },
  };
  const options = optionsOf(given);
  expect([options.direction, options.direction]).toEqual(["LR", "LR"]);
  expect(read).toHaveBeenCalledTimes(1);
  expect(own(options)).toBe(given);
});

test("two fields of one name that cannot be read are told each with its own error", () => {
  const failing = (error: Error) =>
    Object.defineProperty({}, "color", {
      enumerable: true,
      get() {
        throw error;
      },
    });
  const [one, other] = [new Error("one"), new Error("other")];
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  render(GraphView, {
    ...{ nodes: [HEART, AORTA], label: "Anatomy", ondataissue },
    edges: [{ source: "a", target: "b" }],
    graphStyle: { node: failing(one), edge: failing(other) },
  });
  const told = ondataissue.mock.calls.map(
    ([issue]) => (issue as { value?: unknown }).value,
  );
  expect(new Set(told)).toEqual(new Set([one, other]));
  expect(told).toHaveLength(2);
});

test("the search finds a node that has come into the same list by the next letter", async () => {
  const nodes: GraphNode[] = [HEART];
  render(GraphSearch, { nodes, onchoose: () => undefined });
  const field = screen.getByRole("combobox");
  await fireEvent.input(field, { target: { value: "h" } });
  nodes.push({ id: "c", label: "Hepatic vein" });
  await fireEvent.input(field, { target: { value: "he" } });
  expect(screen.getAllByRole("option")).toHaveLength(2);
});

test("where the text closes by itself for being too long, Enter opens nothing: the focus is on it, and not on its summary", async () => {
  const { rerender } = render(GraphView, {
    ...{ nodes: [HEART, AORTA], edges: [], label: "Anatomy" },
    onnodeclick: () => undefined,
  });
  const name = await screen.findByRole("button", { name: "Heart" });
  name.focus();
  await rerender({
    edges: ring(10_001).edges.map(() => ({ source: "a", target: "b" })),
  });
  await tick();
  expect(document.querySelector("details")!.open).toBe(false);
  expect(document.activeElement).toBe(document.querySelector("details"));
});

test.each(["label", "type"])(
  "a list that many records share as their %s is made into one text, once",
  (field) => {
    const shared = ["part", "of"];
    const text = vi.spyOn(shared, "toString");
    const { nodes, edges } = ring(50, { [field]: shared }, { [field]: shared });
    const data = usableData(nodes, edges);
    expect(text.mock.calls.length).toBeLessThanOrEqual(2);
    for (const one of [...data.nodes, ...data.edges])
      expect(one[field as "label"]).toBe("part,of");
  },
);

const unreadable = (field: string) =>
  Object.defineProperty({}, field, {
    enumerable: true,
    get() {
      throw new Error("not to be read");
    },
  });

test("a menu passes over an item that is none, and a legend and a choice of layouts over what cannot be read", () => {
  render(GraphMenu, {
    ...{ at: { x: 0, y: 0 }, label: "Heart", onclose: () => undefined },
    items: [null as never, { label: "Open", onselect: () => undefined }],
  });
  expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  render(GraphLegend, { nodeTypes: ["organ"], hidden: unreadable("node") });
  expect(screen.getByText("organ")).toBeTruthy();
  render(GraphLayoutChooser, {
    ...{ layouts: ["grid"], layout: "grid", onchoose: () => undefined },
    messages: unreadable("names"),
  });
  expect(screen.getByRole("combobox").textContent.trim()).toBe("Grid");
});

test("a legend whose graphStyle has types that cannot be read lists none of them", () => {
  render(GraphLegend, { graphStyle: unreadable("nodeTypes") });
  expect(screen.getByRole("group").textContent.trim()).toBe("");
});

test("an edge whose end can be written once only is told all the same, also where nobody listens", () => {
  const warned = vi.spyOn(console, "warn").mockReturnValue();
  let times = 0;
  const end = {
    toString() {
      if ((times += 1) > 1) throw new Error("once");
      return "nowhere";
    },
  };
  const edges = [{ source: "a", target: end as never }];
  render(GraphView, { nodes: [HEART], edges, label: "Anatomy" });
  expect(warned.mock.calls.map(([text]) => text as string)).toEqual([
    'SvelteKG: the edge from "a" to "" lacks a node.',
  ]);
});

test("a search that shows no matches at all counts the only one, and Enter chooses nothing", async () => {
  const onchoose = vi.fn();
  render(GraphSearch, { nodes: [HEART], limit: 0, onchoose });
  const field = screen.getByRole("combobox");
  await fireEvent.input(field, { target: { value: "h" } });
  expect(screen.getByRole("status").textContent).toContain("0 of 1");
  await fireEvent.keyDown(field, { key: "Enter" });
  expect(onchoose).not.toHaveBeenCalled();
});

test("leaves under the first and the second node are no group with one under the twelfth", () => {
  const lists = (of: Record<number, number[]>) =>
    Array.from({ length: 15 }, (_, at) => of[at] ?? []);
  const up = lists({ 13: [1, 2], 14: [12] });
  const down = lists({ 1: [13], 2: [13], 12: [14] });
  const seats = apart(
    {
      ...{ up, down, beside: lists({}) },
      rank: up.map(({ length }) => Number(length > 0)),
      ranked: up.map(({ length }) => length),
      held: up.map(() => undefined),
    },
    [13, 14, 1, 2, 12],
  );
  expect(seats.map(({ nodes }) => nodes)).toEqual([[13], [14], [1], [2], [12]]);
});

test("edges between the first and the eleventh node have a key for each way", () => {
  const keyOf = edgeKeys();
  const edge = (source: string, target: string) => ({ source, target });
  for (let i = 0; i < 12; i += 2) keyOf(edge(`n${i}`, `n${i + 1}`));
  const keys = [edge("n1", "n11"), edge("n11", "n1")].map((one) => keyOf(one));
  expect(new Set(keys).size).toBe(2);
});

test("a long label is not cut within a character", () => {
  const label = `${long("n", 999)}\u{1f9e0}${long("n", 9)}`;
  const [node] = usableData([{ id: "a", label }], []).nodes;
  expect(node.label).toBe(`${long("n", 999)}…`);
});

test("no words stand for no type, also where a type is called undefined", () => {
  expect(textOfType({ undefined: "Unknown" }, undefined)).toBeUndefined();
});

test("neighbours by an empty type and by none stand together", () => {
  const star = (types: readonly (string | undefined)[]) =>
    layOut(
      {
        nodes: ["m", ..."abcdef"].map((id) => ({ id, label: id })),
        edges: [..."abcdef"].map((source, i) => ({
          ...{ source, target: "m" },
          type: types[i % types.length],
        })),
      },
      "radial",
      {},
    );
  expect(star(["", undefined])).toEqual(star([undefined]));
  expect(star(["is_a", undefined])).not.toEqual(star([undefined]));
});
