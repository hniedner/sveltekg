import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions } from "../types.ts";
import { ForceRun } from "./force.js";
import { layOut, resolve, type LayoutName } from "./layout.js";
import { placeNew, usualGap } from "./place-new.js";
import type { Place, Places } from "./place.ts";

export interface Arrangement {
  /** The same map as before when no node was placed or removed */
  readonly positions: Places;
  /** The graph was laid out anew and is to be shown whole */
  readonly fit: boolean;
}

interface State {
  readonly data: GraphData;
  readonly active: LayoutName;
  readonly wanted: string;
  readonly positions: Map<string, Place>;
  /** For new nodes, from the last layout */
  readonly gap: number;
}

// What was asked for, as far as the active layout reads it
function asked(
  name: GraphLayout,
  active: LayoutName,
  { hierarchyTypes, direction = "BT", center }: LayoutOptions,
): string {
  const read = {
    force: [],
    concentric: [],
    grid: [],
    radial: [center],
    hierarchy: [direction, hierarchyTypes],
  }[active];
  return JSON.stringify([name, name === "auto" && hierarchyTypes, read]);
}

// Whether both have the same nodes and edges, in the same order
function sameShape(a: GraphData, b: GraphData): boolean {
  const shape = ({ nodes, edges }: GraphData) =>
    JSON.stringify([
      nodes.map(({ id }) => id),
      edges.map(({ source, target }) => [source, target]),
    ]);
  return shape(a) === shape(b);
}

/** Where the nodes stand, through changes of the data, the layout and its options */
export class Positions {
  #state: State | undefined;
  #layout = 0;
  #run: ForceRun | undefined;

  /** Counts the full layouts */
  get layout(): number {
    return this.#layout;
  }

  /** The layout the nodes stand in, also when `auto` would by now choose another */
  get active(): LayoutName | undefined {
    return this.#state?.active;
  }

  /** The layout that is still being computed; `follow` takes the places over from it */
  get run(): ForceRun | undefined {
    return this.#run;
  }

  /** Puts the nodes where the run has them by now, in the same map, and answers with it */
  follow(): Places | undefined {
    const { positions } = this.#state ?? {};
    this.#run?.places().forEach((place, id) => positions?.set(id, place));
    if (this.#run?.done) this.#end();
    return positions;
  }

  #end(): void {
    this.#run = undefined;
    if (this.#state)
      this.#state = {
        ...this.#state,
        gap: usualGap(this.#state.positions),
      };
  }

  of(id: string): Place | undefined {
    return this.#state?.positions.get(id);
  }

  /**
   * Puts a node elsewhere until the graph is laid out anew, and answers whether there is such a node. The map stays the
   * same one, so a drawing that has moved the node itself is not made again
   */
  move(id: string, place: Place): boolean {
    if (!this.#state?.positions.has(id)) return false;
    this.#state.positions.set(id, place);
    this.#run?.hold(id, place);
    return true;
  }

  /** The next update lays out anew */
  forget(): void {
    this.#state = undefined;
  }

  update(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    const last = this.#state;
    if (!last || !this.#stays(last, data, asked(name, last.active, options)))
      return this.#layOut(data, name, options);
    if (last.data === data) return { positions: last.positions, fit: false };
    const positions = new Map(placeNew(data, last.positions, last.gap));
    this.#state = { ...last, data, positions };
    return { positions, fit: false };
  }

  // One node that is left is no arrangement to keep: a concept that is expanded for the first time, or a step to its
  // neighbour, is another graph
  #stays(last: State, data: GraphData, wanted: string): boolean {
    if (last.wanted !== wanted) return false;
    // While it is computed there are no places yet to keep
    if (this.#run) return sameShape(last.data, data);
    const kept = data.nodes.filter(({ id }) => last.positions.has(id)).length;
    return kept > 1 || kept === data.nodes.length;
  }

  #layOut(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    this.#layout += 1;
    const active = resolve(data, name, options);
    this.#run = active === "force" ? new ForceRun(data) : undefined;
    const positions = new Map(
      this.#run?.places() ?? layOut(data, active, options),
    );
    const wanted = asked(name, active, options);
    const gap = usualGap(positions);
    this.#state = { data, active, wanted, positions, gap };
    return { positions, fit: true };
  }
}
