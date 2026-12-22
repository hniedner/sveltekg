import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions } from "../types.ts";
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

/** Where the nodes stand, through changes of the data, the layout and its options */
export class Positions {
  #state: State | undefined;
  #layout = 0;

  /** Counts the full layouts */
  get layout(): number {
    return this.#layout;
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
    const positions = new Map(layOut(data, active, options));
    const wanted = asked(name, active, options);
    const gap = usualGap(positions);
    this.#state = { data, active, wanted, positions, gap };
    return { positions, fit: true };
  }
}
