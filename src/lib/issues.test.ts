import { afterEach, expect, test, vi } from "vitest";
import { listener, unheard, warn } from "./issues.ts";
import type { DataIssue } from "./types.ts";

const node = { id: "a", label: "Heart" };
const other = { id: "b", label: "Organ" };
const issue = (value: unknown, of?: typeof node): DataIssue => ({
  kind: "unusable-style",
  field: "color",
  value,
  of,
});

afterEach(() => vi.restoreAllMocks());

test("an issue is told from another by its node, its field and its value", () => {
  const first = issue("red");
  const ofNode = issue("red", node);
  expect(unheard([], [first, issue("red"), ofNode, issue("blue")])).toEqual([
    first,
    ofNode,
    issue("blue"),
  ]);
  expect(unheard([first], [issue("red"), ofNode])).toEqual([ofNode]);
});

test("the same fault of two nodes is an issue of each", () => {
  const both = [issue("red", node), issue("red", other)];
  expect(unheard([], both)).toEqual(both);
});

// As data may hold them: neither JSON.stringify nor String takes both
const circular: Record<string, unknown> = {};
circular.self = circular;
test.each([
  ["circular", circular],
  ["without a text form", { toString: 1, valueOf: 1 }],
  ["a bigint", 1n],
])("a value that is %s is an issue like any other", (_, value) => {
  expect(unheard([], [issue(value)])).toHaveLength(1);
});

test.each<[string, (one: unknown) => DataIssue]>([
  ["node", (one) => ({ kind: "unusable-node", node: one })],
  ["edge", (one) => ({ kind: "unusable-edge", edge: one })],
])(
  "each unusable %s that is an object is an issue of its own; what is no object is one for all",
  (_, unusable) => {
    const [one, two] = [{}, {}].map(unusable);
    const none = [null, 5, "x"].map(unusable);
    expect(unheard([], [one, two, ...none])).toEqual([one, two, none[0]]);
  },
);

const unplaced = (of: typeof node): DataIssue => ({
  kind: "unplaced-node",
  node: of,
});
const failed = (error: unknown): DataIssue => ({
  kind: "failed-layout",
  error,
});

test("each node without a place is heard once for the same data, and again for other data", () => {
  const data = {};
  const fresh = listener();
  const hear = (of: object, ...now: DataIssue[]) => {
    let heard: DataIssue[] | undefined;
    expect(() => (heard = fresh(of, now))).not.toThrow();
    return heard;
  };
  const both = [unplaced(node), unplaced(other)];
  expect(hear(data, ...both)).toEqual(both);
  expect(hear(data, ...both)).toEqual([]);
  expect(hear({}, unplaced(node))).toEqual([unplaced(node)]);
});

test("with other data an issue of the data before is new again, also when it comes later", () => {
  const fresh = listener();
  const data = {};
  expect(fresh({}, [unplaced(node)])).toEqual([unplaced(node)]);
  expect(fresh(data, [])).toEqual([]);
  expect(fresh(data, [unplaced(node)])).toEqual([unplaced(node)]);
});

// A function may throw anything
test.each([
  ["an error", new Error("no arrangement")],
  ["a text", "no arrangement"],
  ["nothing", undefined],
  ["an object without a text form", { toString: 1, valueOf: 1 }],
])(
  "a layout that failed with %s is heard, and warned of where nobody listens",
  (_, error) => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    let heard: DataIssue[] | undefined;
    expect(() => {
      heard = unheard([], [failed(error)]);
      warn(failed(error));
    }).not.toThrow();
    expect(heard).toEqual([failed(error)]);
    expect(warned).toHaveBeenCalledOnce();
    expect(warned.mock.calls[0][0]).toMatch(/layout/i);
  },
);

test("a warning of a node without a place names the node", () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(() => warn(unplaced(other))).not.toThrow();
  expect(warned.mock.calls).toEqual([
    [expect.stringContaining('"b"'), unplaced(other)],
  ]);
});

const edge = { source: "a", target: "nowhere" };
test.each<[string, DataIssue, string[]]>([
  ["a repeated node", { kind: "duplicate-node", node }, ['"a"']],
  ["a dangling edge", { kind: "dangling-edge", edge }, ['"a"', '"nowhere"']],
  ["a style of a text", issue("red"), ["color", '"red"']],
  ["a style of a number", issue(-1), ["color", "be -1"]],
  ["a style without a text form", issue(circular), ["color", "object"]],
  [
    "a style function that failed",
    { kind: "failed-style", of: node, error: undefined },
    ["style function failed"],
  ],
  ["a node without an id", { kind: "unusable-node", node: {} }, ["no id"]],
  ["an edge of no use", { kind: "unusable-edge", edge: null }, ["edge", "no"]],
])("a warning of %s says what it is about", (_, one, words) => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  warn(one);
  expect(warned).toHaveBeenCalledOnce();
  for (const word of words) expect(warned.mock.calls[0][0]).toContain(word);
});

test("for the warnings of many edges the ids of the nodes are read once", () => {
  const warned = vi.spyOn(console, "warn").mockReturnValue();
  const read = vi.fn(() => "a");
  const nodes = [Object.defineProperty({ ...node }, "id", { get: read })];
  for (let i = 0; i < 50; i += 1)
    warn({ kind: "dangling-edge", edge: { ...edge } }, nodes);
  expect(warned).toHaveBeenCalledTimes(50);
  expect(read).toHaveBeenCalledTimes(1);
});

test("a filter that fails is told with what it says, once for the same data", () => {
  const filter = (error: unknown): DataIssue => ({
    kind: "failed-filter",
    error,
  });
  const both = [filter(new Error("no rights")), filter(new Error("no rights"))];
  expect(unheard([], both)).toEqual([both[0]]);
  const heard = vi.spyOn(console, "warn").mockReturnValue();
  warn(both[0]);
  warn(filter("a text"));
  expect(heard.mock.calls.map(([said]) => String(said))).toEqual([
    expect.stringMatching(/nothing of the graph is shown: no rights/),
    expect.stringMatching(/nothing of the graph is shown: it threw no error/),
  ]);
});

test.each<[string, DataIssue, string]>([
  [
    "is no id",
    { kind: "unusable-edge-id", edge: { source: "a", target: "b" } },
    "an edge's id is no text or number",
  ],
  [
    "another edge has",
    { kind: "duplicate-edge-id", edge: { source: "a", target: "b", id: "e1" } },
    'the edge id "e1" is taken',
  ],
])("the warning of an edge whose id %s says so", (_, one, words) => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  warn(one);
  expect(warned.mock.calls[0][0]).toContain(words);
});
