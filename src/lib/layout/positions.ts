import type { GraphData } from "../data.ts";
import type { GraphLayout, LayoutOptions } from "../types.ts";
import { ForceRun } from "./force.js";
import { layOut, resolve, type LayoutName } from "./layout.js";
import { around, between, startsOf } from "./growth.js";
import { placeNew, usualGap } from "./place-new.js";
import type { Place, Places } from "./place.ts";
import { centre } from "./rings.js";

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
  /** The nodes in the middle of the radial layout, which a graph that grows keeps */
  readonly center: readonly string[];
}

/** Nodes that go to the places of another layout around the same node */
interface Glide {
  /** Where they go. A node that is dragged meanwhile is not among them */
  readonly to: Map<string, Place>;
  readonly from: Places;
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

// So many nodes settle in one go without the page standing still for long: 0.3 s for twice as many (measured)
const AT_ONCE = 1000;

// The layouts that show how the edges lead
const RANKED = new Set<LayoutName>(["hierarchy", "radial"]);

const middle = (
  active: LayoutName,
  data: GraphData,
  wanted: readonly string[] | undefined,
) => (active === "radial" ? centre(data, wanted) : []);

// Whether both have the same nodes and edges, in whatever order they came. The types count where they rank
function sameShape(a: GraphData, b: GraphData, active: LayoutName): boolean {
  const shape = ({ nodes, edges }: GraphData) =>
    JSON.stringify([
      nodes.map(({ id }) => id).sort(),
      edges
        .map(({ source, target, type }) =>
          JSON.stringify([source, target, active === "hierarchy" && type]),
        )
        .sort(),
    ]);
  return shape(a) === shape(b);
}

// The center that is asked for, or while none of it is in the data the one there was
const centerOf = (
  { nodes }: GraphData,
  wanted: readonly string[] = [],
  last: readonly string[],
) => (nodes.some(({ id }) => wanted.includes(id)) ? wanted : last);

/** Where the nodes stand, through changes of the data, the layout and its options */
export class Positions {
  #state: State | undefined;
  #layout = 0;
  #run: ForceRun | undefined;
  // The run settles a change, and there are places already
  #again = false;
  #glide: Glide | undefined;
  // A change has begun that nobody has drawn
  #begun = false;
  // Until the graph is laid out anew
  readonly #dragged = new Map<string, Place>();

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

  /** What moves the nodes by now: another object for each movement */
  get moving(): object | undefined {
    return this.#run ?? this.#glide;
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
    // Measured anew after each change, the gap would shrink with every step
    if (this.#state && !this.#again)
      this.#state = {
        ...this.#state,
        gap: usualGap(this.#state.positions),
      };
  }

  /**
   * After a change that keeps the graph: at once at their new places when `still`, else the nodes are where they were
   * and move there. A large force graph settles in frames in any case. Answers whether there was such a change.
   */
  settle(still: boolean): boolean {
    if (!this.#begun) return false;
    this.#begun = false;
    if (still) this.#finish();
    else this.#glide?.from.forEach((place, id) => this.#put(id, place));
    return true;
  }

  #put(id: string, place: Place): void {
    this.#state?.positions.set(id, place);
  }

  #finish(): void {
    this.#glide = undefined;
    if (this.#state!.positions.size > AT_ONCE) return;
    while (this.#run) {
      this.#run.step();
      if (this.#run.done) this.follow();
    }
  }

  /** Puts the nodes that glide so far on their way, from 0 to 1, in the same map, and answers with it */
  glide(share: number): Places | undefined {
    const { from, to } = this.#glide ?? {};
    to?.forEach((place, id) =>
      this.#put(id, between(from!.get(id)!, place, share)),
    );
    if (share === 1) this.#glide = undefined;
    return this.#state?.positions;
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
    this.#dragged.set(id, place);
    this.#run?.hold(id, place);
    this.#glide?.to.delete(id);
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
    if (last.data !== data && !sameShape(last.data, data, last.active))
      return { positions: this.#layOutAgain(last, data, options), fit: false };
    // Other objects for the same graph move nothing, nor end what moves
    this.#state = { ...last, data };
    return { positions: last.positions, fit: false };
  }

  // The nodes stay under a layout whose shape says nothing of the edges. Under the others the shape is kept, and what the
  // user looks at stays
  #layOutAgain(last: State, data: GraphData, options: LayoutOptions): Places {
    const { active } = last;
    this.#dropDragged(data);
    const center = middle(
      active,
      data,
      centerOf(data, options.center, last.center),
    );
    const positions = RANKED.has(active)
      ? this.#glideTo(last, data, { ...options, center })
      : new Map(placeNew(data, last.positions, last.gap));
    this.#state = { ...last, data, positions, center };
    if (active === "force") this.#settleAgain(data, positions);
    this.#begun = true;
    return positions;
  }

  #dropDragged({ nodes }: GraphData): void {
    const ids = new Set(nodes.map(({ id }) => id));
    for (const id of this.#dragged.keys())
      if (!ids.has(id)) this.#dragged.delete(id);
  }

  #glideTo(
    last: State,
    data: GraphData,
    options: LayoutOptions,
  ): Map<string, Place> {
    const whole = layOut(data, last.active, options);
    const to = around(whole, last, data, this.#dragged);
    this.#glide = { from: startsOf(data, last.positions, to), to };
    return new Map(to);
  }

  #settleAgain(data: GraphData, positions: Places): void {
    const run = new ForceRun(data, positions);
    this.#dragged.forEach((place, id) => run.hold(id, place));
    this.#run = run;
    this.#again = true;
  }

  // One node that is left is no arrangement to keep: a concept that is expanded for the first time, or a step to its
  // neighbour, is another graph
  #stays(last: State, data: GraphData, wanted: string): boolean {
    if (last.wanted !== wanted) return false;
    // While it is computed there are no places yet to keep
    if (this.#run && !this.#again)
      return sameShape(last.data, data, last.active);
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
    this.#again = false;
    this.#begun = false;
    this.#glide = undefined;
    this.#dragged.clear();
    const positions = new Map(
      this.#run?.places() ?? layOut(data, active, options),
    );
    const wanted = asked(name, active, options);
    const gap = usualGap(positions);
    const center = middle(active, data, options.center);
    this.#state = { data, active, wanted, positions, gap, center };
    return { positions, fit: true };
  }
}
