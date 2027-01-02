// The mark of a kind of relation that does not hold, `graphStyle.edgeTypes[type].mark`: from where it is read, what cannot
// be used, the legend's sample and a saved look. That it moves nothing: relation-marks-places.test.ts. How the strokes look on a line: site/browser/relation-marks.spec.ts. The
// types: test/types/OwnTypes.svelte
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { api, textOf, thrownBy } from "../../test/looks.ts";
import { throwsAt } from "../../test/odd-records.ts";
import { styleWith } from "../../test/rules-stage.ts";
import { segmentsOf } from "../../test/svg-path.ts";
import {
  GraphLegend,
  GraphSearch,
  GraphView,
  type DataIssue,
  type GraphViewProps,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES = [
  { id: "a", label: "Plague" },
  { id: "b", label: "Fever" },
  { id: "c", label: "Rash" },
];
const EDGES = [
  { source: "a", target: "b", type: "excludes", evidence: "weak" },
  { source: "a", target: "c", type: "excludes", evidence: "strong" },
  { source: "b", target: "c", type: "part_of", evidence: "strong" },
];
const COLOR = "#d00000";
const MARKED = { mark: "struck" };
const excluding = (style: object) =>
  styleWith({ edgeTypes: { excludes: { color: COLOR, ...style } } });

async function shown(graphStyle: object, more: Partial<GraphViewProps> = {}) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const drawn = await drawnGraph({
    ...{ nodes: NODES, edges: EDGES, graphStyle, ondataissue },
    ...more,
  });
  flushSync();
  const told = () => ondataissue.mock.calls.map(([issue]) => issue);
  return { ...drawn, told };
}

/** The parts of each sample of the legend, by their attributes: they have no role */
function samples(graphStyle: object): Record<string, string>[][] {
  const { container, unmount } = render(GraphLegend, { graphStyle });
  const all = [...container.querySelectorAll("svg")].map((sample) =>
    [...sample.children].map((part) =>
      Object.fromEntries([...part.attributes].map((it) => [it.name, it.value])),
    ),
  );
  unmount();
  return all;
}

/** What the mark adds to the one sample */
function added(style: object, mark: unknown = "struck") {
  const [bare] = samples(excluding(style)).map((parts) =>
    parts.map((part) => JSON.stringify(part)),
  );
  const [marked] = samples(excluding({ ...style, mark }));
  // The line and its head stay as they are
  expect(marked.map((part) => JSON.stringify(part))).toEqual(
    expect.arrayContaining(bare),
  );
  return marked.filter((part) => !bare.includes(JSON.stringify(part)));
}

test.each([
  [1, "solid"],
  [4, "dashed"],
  [12, "dotted"],
])(
  "the legend's sample of a struck kind, %i px wide and %s, has two slanted strokes across its line, in its colour",
  (width, line) => {
    const strokes = added({ width, line });
    const lines = strokes.flatMap(({ d }) => segmentsOf(d));
    expect(lines).toHaveLength(2);
    for (const [from, to] of lines) {
      const [top, bottom] = [from, to].sort((a, b) => a[1] - b[1]);
      expect(top[1]).toBeLessThanOrEqual(-width / 2 - 2);
      expect(bottom[1]).toBeGreaterThanOrEqual(width / 2 + 2);
      // Within the sample, which is 24 high, and on the line, before its head
      expect(Math.max(-top[1], bottom[1])).toBeLessThanOrEqual(12);
      expect(Math.min(top[0], bottom[0])).toBeGreaterThan(2);
      expect(Math.max(top[0], bottom[0])).toBeLessThanOrEqual(28);
      expect(top[0] - bottom[0]).not.toBe(0);
    }
    // Beside each other, and the same way
    const [one, other] = lines.map(([from, to]) => to[0] - from[0]);
    expect(Math.sign(one)).toBe(Math.sign(other));
    expect(lines[0][0][0]).not.toBe(lines[1][0][0]);
    for (const stroke of strokes) {
      expect(stroke.stroke).toBe(COLOR);
      expect(stroke).not.toHaveProperty("stroke-dasharray");
    }
  },
);

const unusable = (value: unknown) => ({
  ...{ kind: "unusable-style", field: "edgeTypes.excludes.mark", value },
});

// Of two edges of the kind
test.each<unknown>([
  ...["crossed", "Struck", "", "toString", "__proto__"],
  ...[null, true, 1, ["struck"], {}],
])("%j is no mark: told once, and it counts as none", async (mark) => {
  const { told, change } = await shown(excluding({ mark }));
  expect(told()).toEqual([unusable(mark)]);
  // The same fault in a style that is made anew
  await change({ graphStyle: excluding({ mark }) });
  expect(told()).toHaveLength(1);
  expect(added({}, mark)).toEqual([]);
});

test("a mark that throws when it is read is told once with its error, and the rest of the style stands", async () => {
  const graphStyle = styleWith({
    edgeTypes: { excludes: throwsAt({ color: COLOR, ...MARKED }, "mark") },
  });
  const { told, styled } = await shown(graphStyle);
  expect(told()).toEqual([unusable(expect.any(Error))]);
  expect(styled().edges[0].color).toBe(COLOR);
});

// A guard
test.each([["struck"], [undefined]])(
  "with the mark %s nothing is told",
  async (mark) => {
    const { told } = await shown(excluding({ mark }));
    expect(told()).toEqual([]);
  },
);

const byEvidence = (style: object) => ({
  edgeRules: [{ by: "evidence", values: { weak: style, strong: style } }],
});

// A guard: a mark belongs to a kind, never to one edge, a value or all. One that could not be used is not told there
test.each<[string, (mark: object) => object]>([
  ["the style of all edges", (mark) => ({ graphStyle: { edge: mark } })],
  ["a rule", (mark) => ({ graphStyle: byEvidence(mark) })],
  [
    "a state",
    (mark) => ({
      graphStyle: {
        states: { edge: { hovered: mark, selected: mark, muted: mark } },
      },
    }),
  ],
  ["the application's function", (mark) => ({ edgeStyle: () => mark })],
])("in %s a mark does nothing and nothing is told", async (_, given) => {
  const props = (mark: object) => given(mark) as Partial<GraphViewProps>;
  const bare = await shown({}, props({ width: 3 }));
  const expected = bare.styled();
  bare.leave();
  for (const mark of ["struck", "crossed"]) {
    const { told, styled, leave } = await shown({}, props({ width: 3, mark }));
    expect(styled()).toEqual(expected);
    expect(told()).toEqual([]);
    leave();
  }
});

// A guard
test("in the legend a mark for all edges or in a rule adds nothing to a sample", () => {
  const styles = (mark: object) => ({
    ...byEvidence({ width: 3, ...mark }),
    edge: mark,
    edgeTypes: { part_of: { width: 2 } },
  });
  const bare = samples(styles({}));
  expect(bare).toHaveLength(3);
  expect(samples(styles(MARKED))).toEqual(bare);
});

const inLook = (style: object) => ({
  graphStyle: { edgeTypes: { excludes: { line: "dashed", ...style } } },
});

test("a saved look keeps the mark of a kind", () => {
  const { writeLook, readLook } = api();
  let text = "not written";
  expect(() => (text = writeLook(inLook(MARKED)))).not.toThrow();
  expect(readLook(text)).toEqual({ look: inLook(MARKED), issues: [] });
});

test("null for a mark in a saved look is as if it were not there, as for a line", () => {
  expect(api().readLook(textOf(inLook({ mark: null })))).toEqual({
    look: inLook({}),
    issues: [],
  });
});

// A guard: so it is today with a field that no style has
test("in a saved look a mark that is none is left out and told, and not written", () => {
  const { readLook, writeLook } = api();
  const look = inLook({ mark: "crossed" });
  expect(readLook(textOf(look))).toEqual({
    look: inLook({}),
    issues: [{ field: "graphStyle.edgeTypes.excludes.mark", value: "crossed" }],
  });
  expect(thrownBy(() => writeLook(look)).message).toContain("mark");
});

const KEPT = { color: COLOR };
// A guard: it would do nothing there
test.each<[string, (style: object) => object]>([
  ["edge", (style) => ({ edge: style })],
  [
    "edgeRules[0].values.weak",
    (style) => ({ edgeRules: [{ by: "evidence", values: { weak: style } }] }),
  ],
  ["states.edge.muted", (style) => ({ states: { edge: { muted: style } } })],
])(
  "in %s of a saved look a mark is left out and told, and not written",
  (place, of) => {
    const { readLook, writeLook } = api();
    const look = { graphStyle: of({ ...KEPT, ...MARKED }) };
    expect(readLook(textOf(look))).toEqual({
      look: { graphStyle: of(KEPT) },
      issues: [{ field: `graphStyle.${place}.mark`, value: "struck" }],
    });
    expect(thrownBy(() => writeLook(look)).message).toContain("mark");
  },
);

// A guard: the package adds no word, so the name of the kind has to say it
test("a struck kind that is named with its not reads so in the graph as text, in the legend and in the search", async () => {
  const typeLabels = { edge: { excludes: "does not come with" } };
  const graphStyle = excluding(MARKED);
  // Without a drawing the text is open
  const props = { nodes: NODES, edges: EDGES, label: "Signs" };
  render(GraphView, { ...props, graphStyle, typeLabels });
  const read = (element: Element | null) =>
    element?.textContent.replace(/[→←]/g, " ").replace(/\s+/g, " ").trim();
  const text = read(document.querySelector("details"));
  expect(text).toContain("does not come with: Fever");
  expect(text).toContain("does not come with, from: Plague");
  const legend = render(GraphLegend, { graphStyle, typeLabels });
  expect(read(legend.container.querySelector("li"))).toBe("does not come with");
  render(GraphSearch, {
    ...{ nodes: NODES, edges: EDGES, typeLabels },
    ...{ onchoose: () => {}, onchooseedge: () => {} },
  });
  const field = screen.getByRole("combobox");
  field.focus();
  await fireEvent.input(field, { target: { value: "does not" } });
  expect(screen.getAllByRole("option").map(read)).toEqual([
    "Plague does not come with Fever",
    "Plague does not come with Rash",
  ]);
});
