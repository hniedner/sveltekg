// Marks nodes and edges of the drawing with their states, by id and by the edges' order: what the application says of
// them, and which node or line is pointed at.
import type { Drawn } from "./drawing.ts";
import type { Drawing } from "./drawing-types.ts";
import { keyOf, type DrawnGraph, type Keys } from "./graph.js";
import type { labels } from "./labels.ts";
import type { keepSingles } from "./legible.ts";
import { linePointing } from "./pointing-lines.js";
import { pointing } from "./pointing.js";
import { singlesOf } from "./states.js";
import type { GraphEdge, GraphNode } from "./types.ts";

type OfLines = Pick<Drawing, "markLines" | "onPointLine">;

/**
 * Whether lines have the cursor of what can be clicked, which the library asks of each line when it styles it. `redraw`
 * has it style them anew
 */
export function clickable(redraw: () => void) {
  let are = false;
  const setClickableLines = (now: boolean): void => {
    if (now === are) return;
    are = now;
    redraw();
  };
  return {
    cursor: (): string => (are ? "pointer" : ""),
    offered: { setClickableLines },
  };
}

// Of the names, what hears which lines are to have theirs
type Written = Partial<Pick<ReturnType<typeof labels>, "lines">>;

// The keys of the lines with each of these ids, in their order
function keysOf(graph: DrawnGraph, ids: readonly string[]): string[][] {
  const found = new Map(ids.map((id) => [id, [] as string[]]));
  if (found.size > 0)
    graph.forEachEdge((key, { edge: { id } }) => {
      // A list from outside may hold nothing where an id was meant, and an edge without one is not called by that
      if (id !== undefined) found.get(id)?.push(key);
    });
  return [...found.values()];
}

// The chosen lines and the pointed one, by their ids: again for each graph, whose keys are places in the data
function markingLines(sigma: Drawn, written: Written) {
  let chosen: readonly string[] = [];
  let pointed: string | undefined;
  let marked: string[] = [];
  const set = (keys: readonly string[], state: object) =>
    keys.forEach((key) => sigma.setEdgeState(key, state));
  // Marks them, and answers with their keys, those first whose names matter most
  const put = (graph: DrawnGraph, ids: readonly string[]): string[] => {
    const byId = keysOf(graph, ids);
    set(pointed === undefined ? [] : byId[0], { pointed: true });
    set(keysOf(graph, chosen).flat(), { selected: true });
    return byId.flat();
  };
  const mark = () => {
    const ids = pointed === undefined ? chosen : [pointed, ...chosen];
    if (ids.length === 0 && marked.length === 0) return;
    const graph = sigma.getGraph();
    set(
      marked.filter((key) => graph.hasEdge(key)),
      { selected: false, pointed: false },
    );
    marked = put(graph, ids);
    written.lines?.(marked);
  };
  const choose = (ids: readonly string[] = [], at?: string): void => {
    [chosen, pointed] = [ids, at];
    mark();
  };
  return { mark, choose };
}

// Which node and which line is pointed at, the line only once somebody has asked. `mark` marks the lines of another graph
function pointers(
  sigma: Drawn,
  nodes: ReturnType<typeof pointing>,
  mark: () => void,
) {
  let lines: ReturnType<typeof linePointing> | undefined;
  let isRunning = false;
  let drawn: readonly GraphEdge[] = [];
  const onPointLine: Drawing["onPointLine"] = (listener) =>
    (lines ??= linePointing(sigma, isRunning, drawn)).hear(listener);
  return {
    onPointLine,
    /** Another graph is drawn, with these edges, whose nodes are on their way or not */
    shown(running: boolean, edges: readonly GraphEdge[]): void {
      mark();
      [isRunning, drawn] = [running, edges];
      nodes.shown(running);
      lines?.shown(running, edges);
    },
    moved(running: boolean): void {
      isRunning = running;
      nodes.moved(running);
      lines?.moved(running);
    },
  };
}

export function marking(
  sigma: Drawn,
  keys: Keys,
  nodeAt: (key: string) => GraphNode | undefined,
  singles: Pick<ReturnType<typeof keepSingles>, "mark" | "hover">,
  written: Written & Pick<ReturnType<typeof labels>, "current">,
) {
  const nodes = pointing(sigma, nodeAt, (all) => singles.hover(...all));
  const lines = markingLines(sigma, written);
  const pointed = pointers(sigma, nodes, lines.mark);
  const marks: OfLines &
    Pick<Drawing, "mark" | "current" | "point" | "onPoint"> = {
    markLines: lines.choose,
    onPointLine: (listener) => pointed.onPointLine(listener),
    mark(states, edgeMuted) {
      states.forEach((state, id) => sigma.setNodeState(keys.of(id), state));
      singles.mark(singlesOf(states).map((id) => keys.of(id)));
      // An edge that is there several times is drawn once
      sigma
        .getGraph()
        .forEachEdge((key) =>
          sigma.setEdgeState(key, { muted: edgeMuted[Number(key)] }),
        );
    },
    current(id) {
      const key = keyOf(keys, id);
      written.current(key);
      nodes.ring(key);
    },
    point: (id) => nodes.point(keyOf(keys, id)),
    onPoint: (listener) => nodes.hear(listener),
  };
  return { marks, pointed };
}
