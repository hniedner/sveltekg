import type { GraphData } from "../data.ts";
import type {
  DataIssue,
  GraphLayout,
  LayoutFunction,
  LayoutOptions,
} from "../types.ts";
import { ForceRun } from "./force.js";
import { layOut, resolve, type LayoutName } from "./layout.js";
import { around, between, startsOf, turned } from "./growth.js";
import { placeNew, usualGap } from "./place-new.js";
import { Requests, Unusable, type Answer } from "./request.js";
import type { Place, Places } from "./place.ts";
import { asked, middle, RANKED, readsTypes, sameShape } from "./wanted.js";

export interface Arrangement {
  /** The same map as before when no node was placed or removed */
  readonly positions: Places;
  /** The graph was laid out anew and is to be shown whole */
  readonly fit: boolean;
}

interface State {
  readonly data: GraphData;
  /** Undefined for the application's own */
  readonly active: LayoutName | undefined;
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

// So many nodes settle in one go without the page standing still for long: 0.3 s for twice as many (measured)
const AT_ONCE = 1000;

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
  // It has the places it leads to
  #arrived = false;
  readonly #requests: Requests;
  readonly #unusable = new Unusable();
  // Until the graph is laid out anew
  readonly #dragged = new Map<string, Place>();

  /** `answered` hears that a layout of the application's own has answered later: the next update takes it up */
  constructor(answered: () => void = () => undefined) {
    this.#requests = new Requests(answered);
  }

  /** The application's own layout has yet to answer: with nothing to show until then, or for a graph that has changed */
  get awaited(): "anew" | "change" | undefined {
    return this.#requests.awaited;
  }

  /** What in the last answer of the application's own layout could not be used */
  get issues(): readonly DataIssue[] {
    return this.#unusable.issues(this.#state?.data.nodes ?? []);
  }

  /** Counts the full layouts */
  get layout(): number {
    return this.#layout;
  }

  /**
   * The layout the nodes stand in, also when `auto` would by now choose another; undefined for one of the application's
   * own
   */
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
    const begun = this.#begun;
    this.#begun = false;
    if (this.#arrived) this.#depart(still);
    this.#arrived = false;
    return begun;
  }

  #depart(still: boolean): void {
    if (still) this.#finish();
    else this.#glide?.from.forEach((place, id) => this.#put(id, place));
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
    layout: GraphLayout | LayoutFunction,
    options: LayoutOptions,
  ): Arrangement {
    if (typeof layout === "function")
      return this.#updateOwn(data, layout, options);
    this.#requests.forget();
    this.#unusable.clear();
    return this.#updateNamed(data, layout, options);
  }

  #updateNamed(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    const last = this.#state;
    if (
      !last?.active ||
      !this.#stays(last, data, asked(name, last.active, options))
    )
      return this.#layOut(data, name, options);
    if (!sameShape(last.data, data, readsTypes(last.active)))
      return {
        positions: this.#layOutAgain(last, last.active, data, options),
        fit: false,
      };
    // Other objects for the same graph move nothing, nor end what moves
    this.#state = { ...last, data };
    return { positions: last.positions, fit: false };
  }

  #updateOwn(
    data: GraphData,
    layout: LayoutFunction,
    options: LayoutOptions,
  ): Arrangement {
    const wanted = this.#requests.keyOf(layout, options);
    const last = this.#state;
    const stays = last !== undefined && this.#stays(last, data, wanted);
    if (stays && this.#isAsked(last, data)) this.#state = { ...last, data };
    else {
      const before = this.#prepare(stays ? last : undefined, data, wanted);
      this.#requests.ask(layout, { data, before, options });
    }
    const fit = this.#take(this.#requests.take(), data, wanted);
    return { positions: this.#state!.positions, fit };
  }

  // Shows what can be shown until the answer is there. Answers with the data of the last arrangement, where it stays
  #prepare(
    last: State | undefined,
    data: GraphData,
    wanted: string,
  ): GraphData | undefined {
    if (last && this.awaited !== "anew") return this.#makeRoom(last, data);
    this.#makeWay(data, wanted);
    return undefined;
  }

  #isAsked(last: State, data: GraphData): boolean {
    const { latest } = this.#requests;
    if (!latest) return false;
    return last.data === data || sameShape(latest.data, data, true);
  }

  // Nobody sees where the nodes stand until the answer is there
  #makeWay(data: GraphData, wanted: string): void {
    this.#layAnew(data, undefined, wanted, new Map(layOut(data, "grid", {})));
  }

  // The picture stays, with new nodes near their neighbours
  #makeRoom(last: State, data: GraphData): GraphData | undefined {
    const { awaited, latest } = this.#requests;
    this.#dropDragged(data);
    this.#run = this.#glide = undefined;
    this.#unusable.clear();
    const positions = new Map(placeNew(data, last.positions, last.gap));
    this.#state = { ...last, data, positions };
    this.#begun = true;
    return awaited ? latest!.before : last.data;
  }

  // Answers whether the graph is laid out anew
  #take(answer: Answer | undefined, data: GraphData, wanted: string): boolean {
    if (!answer) return false;
    if ("error" in answer) {
      this.#layOut(data, "force", {});
      this.#state = { ...this.#state!, wanted };
      this.#unusable.found(answer, []);
      return true;
    }
    const places = placeNew(data, answer.places);
    const { before } = this.#requests.latest!;
    if (before)
      this.#glideFrom({ ...this.#state!, active: undefined }, before, places);
    else this.#layAnew(data, undefined, wanted, new Map(places));
    this.#unusable.found(answer, data.nodes);
    return before === undefined;
  }

  // From where the nodes of `last` are to places around the node that was changed since `before`
  #glideFrom(
    last: State,
    before: GraphData,
    places: Places,
  ): Map<string, Place> {
    const { data, positions } = last;
    const to = around(places, { data: before, positions }, data, this.#dragged);
    this.#glide = { from: startsOf(data, positions, to), to };
    this.#state = { ...last, positions: new Map(to) };
    this.#arrived = true;
    return this.#state.positions;
  }

  // The nodes stay under a layout whose shape says nothing of the edges. Under the others the shape is kept, and what the
  // user looks at stays
  #layOutAgain(
    last: State,
    active: LayoutName,
    data: GraphData,
    options: LayoutOptions,
  ): Places {
    this.#dropDragged(data);
    this.#begun = true;
    this.#arrived = true;
    const center = middle(active, data, options.center, last.center);
    const next = { ...last, data, center };
    if (RANKED.has(active))
      return this.#glideFrom(
        next,
        last.data,
        this.#level(last, next, layOut(data, active, { ...options, center })),
      );
    const positions = new Map(placeNew(data, last.positions, last.gap));
    this.#state = { ...next, positions };
    if (active === "force") this.#settleAgain(data, positions);
    return positions;
  }

  // The radial layout says how the nodes stand to each other, not which way is up: that stays as it was
  #level(last: State, { active, data, center }: State, places: Places): Places {
    return active === "radial"
      ? turned(places, last, data, center, this.#dragged)
      : places;
  }

  #dropDragged({ nodes }: GraphData): void {
    const ids = new Set(nodes.map(({ id }) => id));
    for (const id of this.#dragged.keys())
      if (!ids.has(id)) this.#dragged.delete(id);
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
      return sameShape(last.data, data, readsTypes(last.active));
    const kept = data.nodes.filter(({ id }) => last.positions.has(id)).length;
    return kept > 1 || kept === data.nodes.length;
  }

  #layOut(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    const active = resolve(data, name, options);
    const run = active === "force" ? new ForceRun(data) : undefined;
    const positions = new Map(run?.places() ?? layOut(data, active, options));
    this.#layAnew(data, active, asked(name, active, options), positions);
    this.#run = run;
    const center = middle(active, data, options.center);
    this.#state = { ...this.#state!, center };
    return { positions, fit: true };
  }

  #layAnew(
    data: GraphData,
    active: LayoutName | undefined,
    wanted: string,
    positions: Map<string, Place>,
  ): void {
    this.#layout += 1;
    this.#run = undefined;
    this.#again = false;
    this.#begun = false;
    this.#arrived = false;
    this.#glide = undefined;
    this.#dragged.clear();
    this.#unusable.clear();
    const gap = usualGap(positions);
    this.#state = { data, active, wanted, positions, gap, center: [] };
  }
}
