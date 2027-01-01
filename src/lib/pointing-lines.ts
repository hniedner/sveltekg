// Which line is under the pointer, as pointing.ts has it of nodes, but for the keyboard's ring.
import type { Drawn } from "./drawing.ts";
import { own } from "./own.js";
import {
  listenToPointer,
  Pointing,
  type Listener,
  type Seen,
  type Things,
} from "./pointing.js";
import { isSameEdge } from "./pressed.js";
import type { GraphEdge } from "./types.ts";

type SeenOfLines = Omit<Seen, "setNodeState"> & Pick<Drawn, "setEdgeState">;

interface Told {
  readonly edge: GraphEdge;
  readonly alike: number;
}

const isSame = (before: Told, { edge, alike }: Told): boolean =>
  before.alike === alike || own(before.edge) === own(edge);

/**
 * The lines, by a number for each that the pointer comes to: a key of the drawing is a place in the data, where another line
 * may stand by now. `key` is the one the library has a line by
 */
class Lines implements Things<GraphEdge> {
  readonly #sigma: SeenOfLines;
  // The line that was found under the pointer last, and where
  #found:
    | { readonly name: string; readonly key: string; readonly edge: GraphEdge }
    | undefined;
  #count = 0;
  // The library has it there still
  #isUnder = false;
  // All that are drawn, also those that share a line
  #edges: readonly GraphEdge[];
  // The one that was told last, and how many were alike by then
  #told: Told | undefined;

  constructor(sigma: SeenOfLines, edges: readonly GraphEdge[]) {
    this.#sigma = sigma;
    this.#edges = edges;
  }

  #keyFor(name: string): string | undefined {
    if (this.#found?.name !== name) return undefined;
    const { key, edge } = this.#found;
    const graph = this.#sigma.getGraph();
    const isAt = (at: string) =>
      isSameEdge(graph.getEdgeAttribute(at, "edge"), edge);
    return graph.hasEdge(key) && isAt(key) ? key : graph.findEdge(isAt);
  }

  enter(key: string): string {
    const edge = this.#sigma.getGraph().getEdgeAttribute(key, "edge");
    const last = this.#found;
    const isLast = last !== undefined && isSameEdge(last.edge, edge);
    const name = isLast ? last.name : String((this.#count += 1));
    this.#found = { name, key, edge };
    this.#isUnder = true;
    return name;
  }

  leave(): void {
    this.#isUnder = false;
  }

  isDrawn = (name: string): boolean => this.#keyFor(name) !== undefined;

  at = (name: string): GraphEdge | undefined => {
    const key = this.#keyFor(name);
    return key === undefined
      ? undefined
      : this.#sigma.getGraph().getEdgeAttribute(key, "edge");
  };

  unhover = (name: string): void => {
    this.leave();
    this.#sigma.setEdgeState(this.#keyFor(name)!, { isHovered: false });
  };

  // A line stands for the first of several edges that are alike, and for another one once that is hidden or there again:
  // then they are fewer or more. An application may also make its edges anew or put them in another order, and do so for
  // what it hears: if that were told, neither would ever rest
  noteOther = (edge: GraphEdge | undefined): boolean => {
    const last = this.#told;
    this.#told = undefined;
    if (!edge) return false;
    const alike = this.#edges.filter((one) => isSameEdge(one, edge)).length;
    const now = { edge, alike };
    this.#told = now;
    if (!last || !isSameEdge(last.edge, edge)) return false;
    if (!isSame(last, now)) return true;
    this.#told = { ...last, alike };
    return false;
  };

  // It looks hovered by the library's own state
  look = (): void => undefined;

  // Of one that the pointer has left nothing changes
  #hover(key: string | undefined, isHovered: boolean): void {
    if (!this.#isUnder || key === undefined) return;
    if (this.#sigma.getGraph().hasEdge(key))
      this.#sigma.setEdgeState(key, { isHovered });
  }

  /**
   * Another graph is drawn: where the library had a line under the pointer, there may be another one now. It has the line
   * where that is by now, or it would not tell that the pointer has left it
   */
  shown(edges: readonly GraphEdge[]): void {
    this.#edges = edges;
    const found = this.#found;
    const key = found && this.#keyFor(found.name);
    if (!found || key === found.key) return;
    this.#found = key === undefined ? undefined : { ...found, key };
    this.#hover(found.key, false);
    this.#hover(key, true);
  }
}

/** Which line is pointed at: made once somebody listens, so that nothing is done for it on a page where nobody does */
export function linePointing(
  sigma: SeenOfLines,
  isRunning: boolean,
  edges: readonly GraphEdge[],
) {
  const lines = new Lines(sigma, edges);
  const it = new Pointing(sigma, lines, () => undefined);
  sigma.on("enterEdge", ({ edge, event }) =>
    it.enter(lines.enter(edge), event),
  );
  sigma.on("leaveEdge", () => {
    lines.leave();
    it.leave();
  });
  listenToPointer(it, sigma);
  it.moved(isRunning);
  return {
    hear: (listener: Listener<GraphEdge>) => it.hear(listener),
    moved: (running: boolean) => it.moved(running),
    shown(running: boolean, now: readonly GraphEdge[]): void {
      lines.shown(now);
      it.shown(running);
    },
  };
}
