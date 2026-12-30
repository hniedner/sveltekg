// Where it is unclear what `hidden` hides, nothing of the graph is shown, and why is told
import { render, screen } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph, edges, nodes } from "../../test/drawn-graph.ts";
import { UNCLEAR } from "../../test/unclear-hidden.ts";
import { GraphView } from "./index.ts";
import type { DataIssue } from "./types.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const REFUSED = "This graph cannot be shown.";
const GOOD = { nodes, edges, label: "Anatomy" };

test.each(UNCLEAR)(
  "with hidden %s nothing is shown but a sentence, and it is told once",
  (_, make) => {
    const { hidden, thrown } = make();
    const ondataissue = vi.fn<(issue: DataIssue) => void>();
    const { container } = render(GraphView, {
      ...GOOD,
      ondataissue,
      hidden,
    } as never);
    expect(container.textContent.trim()).toBe(REFUSED);
    expect(container.innerHTML).not.toMatch(/Heart|Organ|Chest|\d (node|edge)/);
    expect(screen.queryByRole("img")).toBeNull();
    expect(ondataissue).toHaveBeenCalledTimes(1);
    const issue = ondataissue.mock.calls[0][0] as {
      kind: string;
      error: Error;
    };
    expect(issue.kind).toBe("failed-filter");
    if (thrown) expect(issue.error).toBe(thrown);
    else expect(issue.error.message).toMatch(/\bhidden\b/);
  },
);

test.each(
  UNCLEAR.filter(([name]) =>
    ["a key nodes", "a field node that throws"].includes(name),
  ),
)(
  "with hidden %s and nobody who listens, a development build warns and names hidden",
  (_, make) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(GraphView, { ...GOOD, hidden: make().hidden } as never);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/\bhidden\b/);
  },
);

test.each([
  [["organ"], "this is no plain object"],
  [{ nodes: [] }, "it has a field of another name"],
  [{ node: [{}] }, "an entry can be no type"],
  [{ node: "organ" }, "node is no list"],
  [{ edge: "part_of" }, "edge is no list"],
])("of hidden %j it is told what is unclear", (hidden, what) => {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  render(GraphView, { ...GOOD, ondataissue, hidden } as never);
  const { error } = ondataissue.mock.calls[0][0] as { error: Error };
  expect(error.message).toBe(
    `\`hidden\` is { node, edge }, each a list of types: ${what}`,
  );
});

test("a drawn graph goes when hidden gets unclear, is told of once however often it is given, and is back when it is clear", async () => {
  const ondataissue = vi.fn();
  const it = await drawnGraph({ ...GOOD, ondataissue });
  it.since();
  await it.change({ hidden: { nodes: ["organ"] } } as never);
  expect(it.since()).toContain("destroy");
  expect(screen.getByText(REFUSED)).toBeTruthy();
  expect(screen.queryByRole("img")).toBeNull();
  await it.change({ hidden: { nodes: ["organ"] } } as never);
  expect(ondataissue).toHaveBeenCalledTimes(1);
  await it.change({ hidden: {} });
  await it.loaded(2);
  expect(it.shown()).toEqual(["a", "b", "c"]);
  expect(screen.queryByText(REFUSED)).toBeNull();
  expect(screen.getByText("Graph as text: 3 nodes, 2 edges")).toBeTruthy();
});
