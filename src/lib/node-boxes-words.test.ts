// Nodes that are boxes, in words and beside the drawing: the note after the name in the graph as text and in the button's
// name, the legend's sample, and a saved look. The rest: node-boxes.test.ts
import { render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { api, textOf, thrownBy } from "../../test/looks.ts";
import { styleWith } from "../../test/rules-stage.ts";
import { area, boxOf, ringsOf } from "../../test/svg-path.ts";
import { GraphLegend, GraphView, type GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const boxed = styleWith({ nodeTypes: { term: { box: { noteBy: "code" } } } });
const term = (label: string, more: object) => ({
  ...{ id: label, label, type: "term" },
  ...more,
});

/** Each entry's own name in the graph as text, which is open where there is no drawing */
function inText(nodes: ReturnType<typeof term>[]) {
  const { container, unmount } = render(GraphView, {
    ...{ nodes, edges: [], label: "Terms", graphStyle: boxed },
  });
  flushSync();
  const names = [...container.querySelectorAll(".skg-item > bdi")].map((it) =>
    it.textContent.trim(),
  );
  unmount();
  return names;
}

test.each<[string, object, string]>([
  ["a text", { code: "C9335" }, "Cyst, C9335"],
  ["a number", { code: 5650 }, "Cyst, 5650"],
  ["zero", { code: 0 }, "Cyst, 0"],
  ["a BigInt", { code: 12345678901234567890n }, "Cyst, 12345678901234567890"],
  ["a column of its data", { data: { code: 7 } }, "Cyst, 7"],
  ["its own field before its data", { code: 1, data: { code: 2 } }, "Cyst, 1"],
])("with %s as its note, a box reads so", (_, fields, words) => {
  expect(inText([term("Cyst", fields)])).toEqual([words]);
});

test.each<[string, unknown]>([
  ["a boolean", true],
  ["empty text", ""],
  ["an object", { a: 1 }],
  ["a list", ["x"]],
  ["null", null],
])("%s is no note: a box reads by its name alone", (_, code) => {
  // Beside one that has a note, by which the column is known and the feature shown
  const found = inText([term("Cyst", { code }), term("Ulcer", { code: "U1" })]);
  expect(found).toEqual(["Cyst", "Ulcer, U1"]);
});

test.each<[string, Partial<GraphViewProps>, string]>([
  ["", {}, "Cyst, 5650"],
  [
    ", through the application's words",
    { messages: { node: (label: string) => `[${label}]` } },
    "[Cyst, 5650]",
  ],
])(
  "the button over a box says its note after its name%s",
  async (_, more, name) => {
    await drawnGraph({
      ...{ nodes: [term("Cyst", { code: 5650 })], edges: [] },
      ...{ graphStyle: boxed, ...more },
    });
    await vi.dynamicImportSettled();
    flushSync();
    const button = screen.getByRole("application").querySelector("button");
    expect(button?.getAttribute("aria-label")).toBe(name);
  },
);

test("at the other end of an edge a long note is cut as a long name is", () => {
  const nodes = [term("Cyst", {}), term("Ulcer", { code: "a ".repeat(400) })];
  const { container } = render(GraphView, {
    ...{ nodes, edges: [{ source: "Cyst", target: "Ulcer" }] },
    ...{ label: "Terms", graphStyle: boxed },
  });
  flushSync();
  const [first] = container.querySelectorAll(".skg-item");
  expect(first.textContent).toContain("Ulcer, a a");
  expect(first.textContent.length).toBeLessThan(300);
});

test("a noteBy that throws leaves the names as they are", () => {
  const box = Object.defineProperty({}, "noteBy", {
    enumerable: true,
    get: () => {
      throw new Error("No column.");
    },
  });
  const { container } = render(GraphView, {
    ...{ nodes: [term("Cyst", { code: 1 })], edges: [], label: "Terms" },
    graphStyle: styleWith({ nodeTypes: { term: { box } } }),
  });
  flushSync();
  const name = container.querySelector(".skg-item > bdi");
  expect(name?.textContent.trim()).toBe("Cyst");
});

/** The parts of the one sample of the legend, by their attributes: they have no role */
async function sample(type: object): Promise<Record<string, string>[]> {
  const { container, unmount } = render(GraphLegend, {
    graphStyle: styleWith({ nodeTypes: { term: type } }),
  });
  await vi.dynamicImportSettled();
  flushSync();
  const parts = [...container.querySelectorAll("svg > *")].map((part) =>
    Object.fromEntries([...part.attributes].map((it) => [it.name, it.value])),
  );
  unmount();
  return parts;
}
const FILL = "#d00000";
const RIM = "#ffd000";

function expectBoxShape(d: string) {
  const [ring] = ringsOf(d);
  const { left, right, top, bottom } = boxOf(ring);
  const [width, height] = [right - left, bottom - top];
  expect(width).toBeGreaterThan(height);
  // All but its round corners
  expect(Math.abs(area(ring)) / (width * height)).toBeGreaterThan(0.85);
  expect(Math.abs(area(ring)) / (width * height)).toBeLessThan(0.999);
}

test("the legend's sample of boxes is a rounded rectangle with their fill and border", async () => {
  const [fill, border] = await sample({
    ...{ box: {}, color: FILL, borderColor: RIM, borderWidth: 2 },
    shape: "triangle",
  });
  expect([fill?.fill, border?.fill]).toEqual([FILL, RIM]);
  expectBoxShape(fill.d);
});

test("the legend's sample of boxes that are text alone is a rectangle in the colour of the text", async () => {
  const parts = await sample({
    ...{ box: { textColor: "#0000d0" }, color: "#00000000", borderWidth: 0 },
  });
  const inked = parts.filter((part) => part.fill === "#0000d0");
  expect(inked).toHaveLength(1);
  expectBoxShape(inked[0].d);
});

const BOX = {
  maxWidth: 240,
  maxLines: 2,
  noteBy: "code",
  textColor: { light: "#111111", dark: "#eeeeee" },
};
const inLook = (box: unknown) => ({
  graphStyle: { nodeTypes: { term: { color: FILL, box } } },
});

test.each([BOX, {}])("a saved look keeps the box %j of a type", (box) => {
  const { writeLook, readLook } = api();
  let text = "not written";
  expect(() => (text = writeLook(inLook(box)))).not.toThrow();
  expect(readLook(text)).toEqual({ look: inLook(box), issues: [] });
});

test.each<[string, unknown]>([
  ["maxWidth", 39],
  ["maxWidth", 401],
  ["maxLines", 0],
  ["maxLines", 51],
  ["maxLines", 2.5],
  ["maxLines", "3"],
  ["noteBy", 5],
  ["textColor", "red"],
  ["padding", 3],
])(
  "in a saved look the %s %j of a box cannot be used: it is left out and told, and not written",
  (name, value) => {
    const { readLook, writeLook } = api();
    const look = inLook({ [name]: value });
    expect(readLook(textOf(look))).toEqual({
      look: inLook({}),
      issues: [{ field: `graphStyle.nodeTypes.term.box.${name}`, value }],
    });
    expect(thrownBy(() => writeLook(look)).message).toContain(name);
  },
);

// A guard: so it is today with a field that no style has
test("in a saved look a box for all nodes is left out and told", () => {
  const look = { graphStyle: { node: { color: FILL, box: {} } } };
  expect(api().readLook(textOf(look))).toEqual({
    look: { graphStyle: { node: { color: FILL } } },
    issues: [{ field: "graphStyle.node.box", value: {} }],
  });
});
