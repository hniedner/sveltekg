// A graph on a page that has loaded no layout (held-layouts.ts), for the tests of their loading.
import { screen } from "@testing-library/svelte";
import { expect, vi } from "vitest";
import type { LayoutFunction, ResolvedLayout } from "../src/lib/index.ts";
import { coldPage, ticks, type Fetched } from "./held-layouts.ts";

type Page = Awaited<ReturnType<typeof coldPage>>;
export type Graph = Awaited<ReturnType<Page["drawnGraph"]>>;
export type Props = NonNullable<Parameters<Page["drawnGraph"]>[0]>;

/** What takes each graph of a test off the page */
export const leaving: (() => void)[] = [];

/** To be called after each test */
export async function leaveAll(): Promise<void> {
  leaving.splice(0).forEach((leave) => leave());
  await ticks();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

export const busy = () =>
  screen.getByRole("img", { name: /^Anatomy/ }).getAttribute("aria-busy");

/** What moves the picture or the view, of all that the drawing was asked for since the last look */
export const moves = (graph: Graph): string[] =>
  graph.since().filter((one) => /^(show|place|fit|zoom|glide|jump)/.test(one));

/** A drawn graph, with what it reports by onlayout */
export async function cold(props: Props = {}) {
  const page = await coldPage();
  const told: (ResolvedLayout | undefined)[] = [];
  const onlayout = (now: ResolvedLayout | undefined) => void told.push(now);
  const graph = await page.drawnGraph({
    layout: "radial",
    onlayout,
    ...props,
  });
  leaving.push(() => void graph.leave());
  await vi.waitFor(() => expect(told).toHaveLength(1));
  graph.since();
  const change = async (more: Props) => {
    await graph.change(more);
    page.flushSync();
  };
  // A module arrives, and the nodes of a force layout come to rest
  const arrive = async (name: Fetched) => {
    await page.arrive(name);
    while (graph.waiting()) graph.frame(1000);
  };
  return { page, graph, told, change, arrive };
}

export const lung = { id: "d", label: "Lung" };
export const names = (ids: string) =>
  ids.split(" ").map((id) => ({ id, label: id }));
export const edgesOf = (...pairs: string[]) =>
  pairs.map((pair) => {
    const [source, target] = pair.split(">");
    return { source, target, type: "is_a" };
  });
export const star = {
  nodes: names("a b c d"),
  edges: edgesOf("b>a", "c>a", "d>a"),
};
export const chain = {
  nodes: names("a b c d"),
  edges: edgesOf("b>a", "c>b", "d>c"),
};
export const circle = {
  nodes: names("a b c d"),
  edges: edgesOf("b>a", "c>b", "d>c", "a>d"),
};

/** Layouts of an application's own that fail at once, or a moment later */
export const failingLayouts: [string, LayoutFunction][] = [
  [
    "throws",
    () => {
      throw new Error("none");
    },
  ],
  ["rejects", () => Promise.reject(new Error("none"))],
];

export const kindsOf = (ondataissue: ReturnType<typeof vi.fn>) =>
  ondataissue.mock.calls.map(([issue]) => (issue as { kind: string }).kind);
