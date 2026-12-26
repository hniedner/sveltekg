// GraphView as the text it is where nothing draws it, as in jsdom, and what it tells of its data.
import { render, screen } from "@testing-library/svelte";
import { vi } from "vitest";
import {
  GraphView,
  type DataIssue,
  type GraphEdge,
  type GraphNode,
  type GraphViewProps,
} from "../src/lib/index.ts";

/** The graph where nothing draws it: its text is open */
export async function written(
  nodes: GraphNode[],
  edges: GraphEdge[] = [],
  more: Partial<GraphViewProps> = {},
) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  render(GraphView, {
    ...{ nodes, edges, label: "Anatomy", ondataissue },
    ...more,
  });
  const summary = (await screen.findByText(/^Graph as text: /)).textContent;
  const all = (css: string) =>
    [...document.querySelectorAll(css)].map((one) => one.textContent.trim());
  return {
    summary: summary.trim(),
    titles: () => all(".skg-item > :is(bdi, .skg-name)"),
    headings: () => all(".skg-item li > bdi"),
    links: () => all(".skg-item .skg-link"),
    told: () => ondataissue.mock.calls.map(([issue]) => issue),
  };
}
