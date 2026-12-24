// What the view says of itself is told by a screen reader when it appears: it goes into a status that was on the page
// before, and that is empty while there is nothing to say. Where each notice stands: GraphView.test.ts and
// drawn-settling.test.ts
import { render, screen, waitFor, within } from "@testing-library/svelte";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import {
  drawnGraph,
  edges,
  loadingGraph,
  nodes,
} from "../../test/drawn-graph.ts";
import { GraphView } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NONE = { nodes: [], edges: [] };

const statuses = () =>
  within(screen.getByRole("group", { name: "Anatomy" })).queryAllByRole(
    "status",
  );
const said = () => statuses().map((status) => status.textContent.trim());
const quiet = () => expect(said().filter(Boolean)).toEqual([]);

// The status that holds the words, which are on the page once. Null if none does, or if it is in another status, which
// would tell them again. Each test looks for it among those that were there before the words
function statusOf(words: string | RegExp): HTMLElement | null {
  const status = screen.getByText(words).closest<HTMLElement>("[role=status]");
  const outer = status?.parentElement!.closest("[role=status]") ?? null;
  return outer ? null : status;
}
test("a graph that loses all its nodes says so in a status that was there, and no more once it has nodes", async () => {
  const { change, loaded } = await drawnGraph();
  const before = statuses();
  quiet();
  await change(NONE);
  expect(before).toContain(statusOf("No graph to show"));
  await change({ nodes, edges });
  await loaded(2);
  expect(screen.queryByText("No graph to show")).toBeNull();
  quiet();
});

test.each(["hierarchy", "radial", "force", "grid"] as const)(
  "%s: a graph that is emptied and filled again is drawn anew, without an error",
  async (layout) => {
    const { change, loaded, since } = await drawnGraph({ layout });
    since();
    await change(NONE);
    expect(since()).toEqual(["destroy"]);
    await change({ nodes, edges });
    await loaded(2);
    expect(since()).toContain("show a b c");
    quiet();
  },
);

test("a drawing that the browser takes away is told of, and no more when it is back", async () => {
  const { events, after } = await drawnGraph();
  const before = statuses();
  quiet();
  after(() => events().onLost());
  expect(before).toContain(statusOf(/has stopped this drawing/));
  after(() => events().onRestored());
  quiet();
});

test("a drawing that fails to start is told of", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { create } = await loadingGraph();
  create.mockImplementation(() => {
    throw new Error("no context");
  });
  const before = statuses();
  quiet();
  await screen.findByText("The graph could not be drawn.");
  expect(before).toContain(statusOf("The graph could not be drawn."));
});

// Its effects wait for flushSync: what is on the page before is what a server renders
test("a browser without WebGL2 is told of in a status that is on the page before", () => {
  const target = document.body.appendChild(document.createElement("div"));
  const app = mount(GraphView, {
    target,
    props: { nodes, edges, label: "Anatomy" },
  });
  onTestFinished(() => {
    void unmount(app);
    target.remove();
  });
  const before = statuses();
  quiet();
  flushSync();
  expect(before).toContain(statusOf(/cannot draw the graph/));
});

test("a browser that draws without a graphics card is told of when the graph comes", async () => {
  const { change, loaded } = await loadingGraph(NONE, { slow: true });
  const before = statuses();
  await change({ nodes, edges });
  await loaded();
  expect(before).toContain(statusOf(/without a graphics card/));
});

test("a graph that is arranged out of sight is told of", async () => {
  const { loaded } = await loadingGraph({ layout: "force" }, { still: true });
  const before = statuses();
  quiet();
  await loaded();
  await waitFor(() => screen.getByText("The graph is being arranged."));
  expect(before).toContain(statusOf("The graph is being arranged."));
});

test("a graph without nodes from the start says so once, in a status", () => {
  render(GraphView, { ...NONE, label: "Anatomy" });
  expect(statuses()).toContain(statusOf("No graph to show"));
});
