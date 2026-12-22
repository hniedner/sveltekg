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
