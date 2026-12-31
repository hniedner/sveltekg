import type { GraphData } from "../data.ts";
import type {
  DataIssue,
  GraphLayout,
  LayoutFunction,
  LayoutOptions,
} from "../types.ts";
import type { SeenForce } from "./force-seen.ts";
import { arrange, type Arranged, type LayoutName } from "./layout.js";
import type { RunOf } from "./drawn.ts";
import { lacking, type Part } from "./loaded.js";
import { placeNew, usualGap } from "./place-new.js";
import { Requests, Unusable } from "./request.js";
import type { Place, Places } from "./place.ts";
import { UNSEEN, type Seen } from "./seen.js";
import {
  asBefore,
  dropGone,
  isOtherForm,
  glideOf,
  movedOn,
  restored,
  glided,
  type Arrangement,
  type Glide,
  ended,
  keeps,
  needed,
  rankedAgain,
  Aside,
  laidOut,
  stays,
  type State,
} from "./state.js";
import { middle, RANKED, readsTypes, sameShape } from "./wanted.js";

export type { Arrangement } from "./state.ts";

// So many nodes settle in one go without the page standing still for long: 0.3 s for twice as many (measured)
const AT_ONCE = 1000;

/** Where the nodes stand, through changes of the data, the layout and its options */
export class Positions {
  #state: State | undefined;
  #layout = 0;
  /** Asked for with each layout: one from scratch, or one of a graph that has grown and keeps its picture */
  seen: (data: GraphData, isGrown: boolean) => Seen = () => UNSEEN;
  #run: SeenForce | undefined;
  // The run settles a change, and there are places already
  #again = false;
  #glide: Glide | undefined;
  // A change has begun that nobody has drawn
  #begun = false;
  // It has the places it leads to
  #arrived = false;
  /** What is asked of the application's own layout, which has the room that it is told of */
  readonly requests: Requests;
  /** What could not be used: in the last answer, and in the look of the boxes */
  readonly unusable = new Unusable();
  // The places are for another size: they stay until there are others
  #isStale = false;
  readonly #aside = new Aside();
  /** Where the application's own layout fails now, `force` is not to be had */
  isForceRefused = false;
  // Until the graph is laid out anew
  readonly #dragged = new Map<string, Place>();

  /** `answered` hears that a layout of the application's own has answered later: the next update takes it up */
  constructor(answered: () => void = () => undefined) {
    this.requests = new Requests(answered);
  }

  /** The application's own layout has yet to answer: with nothing to show until then, or for a graph that has changed */
  get awaited(): "anew" | "change" | undefined {
    return this.requests.awaited;
  }

  /**
   * What is to be loaded before an update with these can be asked for. A graph that keeps its picture keeps its layout,
   * which is there; `isAnew`: it is to be forgotten first
   */
  needs(
    data: GraphData,
    layout: GraphLayout | LayoutFunction,
    options: LayoutOptions,
    isAnew: boolean,
  ): Part | undefined {
    if (typeof layout === "function") return undefined;
    const last = isAnew ? undefined : this.#last;
    return needed(last, data, layout, options, this.#isComputed);
  }

  // What is to be kept of: not what stands where there is no picture
  get #last(): State | undefined {
    return this.#isStale || this.isBare ? undefined : this.#state;
  }

  /** There is nothing to show: no layout has placed the nodes, and none is to */
  get isBare(): boolean {
    return this.#aside.isBare;
  }

  // The layout is still being computed, for the first time
  get #isComputed(): boolean {
    return this.#run !== undefined && !this.#again;
  }

  /** What is to be loaded before the failure of the application's own layout can be taken up: `force` takes over */
  get missing(): Part | undefined {
    return this.requests.isFailed ? lacking("force") : undefined;
  }

  /** What in the last answer of the application's own layout could not be used */
  get issues(): readonly DataIssue[] {
    return this.unusable.issues(this.#state?.data.nodes ?? []);
  }

  /** Under which other each node is drawn and where names have room, where the layout says it */
  get drawn(): Arranged | undefined {
    return this.#state?.drawn;
  }

  /** How the edges run, of any that are drawn */
  get runOf(): RunOf {
    return this.#state?.runOf ?? (() => ({}));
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
  get run(): SeenForce | undefined {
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
    if (this.#run?.done) {
      this.#state = ended(this.#state, this.#run, this.#again);
      this.#run = undefined;
    }
    return positions;
  }

  /**
   * After a change that keeps the graph: at once at their new places when `still`, else the nodes are where they were
   * and move there. A large force graph settles in frames in any case. Answers whether there was such a change.
   */
  settle(still: boolean): boolean {
    const [begun, arrived] = [this.#begun, this.#arrived];
    this.#begun = this.#arrived = false;
    if (arrived) this.#depart(still);
    return begun;
  }

  #depart(still: boolean): void {
    if (still) return this.#finish();
    this.#glide?.from.forEach((place, id) =>
      this.#state?.positions.set(id, place),
    );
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
    glided(this.#state?.positions, this.#glide, share);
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

  /** The next update lays out anew, and until then the nodes stay */
  outdate(): void {
    this.#isStale = true;
  }

  /** The next update lays out anew */
  forget(): void {
    this.#aside.keep(this.#state, this.awaited);
    this.#state = undefined;
  }

  update(
    data: GraphData,
    layout: GraphLayout | LayoutFunction,
    options: LayoutOptions,
  ): Arrangement {
    if (typeof layout === "function")
      return this.#updateOwn(data, layout, options);
    this.requests.forget();
    this.unusable.clear();
    return this.#updateNamed(data, layout, options);
  }

  #updateNamed(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    const last = this.#last;
    if (!last || !keeps(last, data, name, options, this.#isComputed))
      return this.#layOut(data, name, options);
    const next = asBefore(last, data);
    const active = last.active!;
    if (!sameShape(last.data, next, readsTypes(active)))
      return {
        positions: this.#layOutAgain(last, active, next, options),
        fit: isOtherForm(last, this.#state!),
      };
    // Other objects for the same graph move nothing, nor end what moves
    this.#state = { ...last, data: next };
    return { positions: last.positions, fit: false };
  }

  #updateOwn(
    data: GraphData,
    layout: LayoutFunction,
    options: LayoutOptions,
  ): Arrangement {
    const wanted = this.requests.keyOf(layout, options);
    const last = this.#last;
    const isKept = last && stays(last, data, wanted, this.#isComputed);
    if (isKept && this.requests.isFor(data, last.data))
      this.#state = { ...last, data };
    else {
      const before = this.#prepare(isKept ? last : undefined, data, wanted);
      this.requests.ask(layout, { data, before, options });
    }
    const fit = this.#take(data, wanted);
    return { positions: this.#state!.positions, fit };
  }

  // Shows what can be shown until the answer is there. Answers with the data of the last arrangement, where it stays
  #prepare(
    last: State | undefined,
    data: GraphData,
    wanted: string,
  ): GraphData | undefined {
    if (last && this.awaited !== "anew") return this.#makeRoom(last, data);
    this.#aside.keep(this.#state, this.awaited);
    // Nobody sees where the nodes stand until the answer is there
    const { places } = arrange(data, "grid", {});
    this.#layAnew(data, undefined, wanted, new Map(places));
    return undefined;
  }

  // Where `force` is not to be had the failure is told, and the picture there was stays. Answers whether it is back in
  // place of what stood for the answer, in which the view may have moved
  #giveUp(data: GraphData, wanted: string): boolean {
    if (!this.missing || !this.isForceRefused) return false;
    const isAnew = this.awaited === "anew";
    this.unusable.found(this.requests.take(false)!, []);
    if (isAnew) this.#state = this.#aside.back(data, wanted) ?? this.#state;
    return isAnew;
  }

  // The picture stays, with new nodes near their neighbours
  #makeRoom(last: State, data: GraphData): GraphData | undefined {
    const { awaited, latest } = this.requests;
    dropGone(this.#dragged, data);
    this.#run = this.#glide = undefined;
    this.unusable.clear();
    this.#state = restored(last, data, last.wanted);
    this.#begun = true;
    return awaited ? latest!.before : last.data;
  }

  // Answers whether the graph is to be shown whole: laid out anew, or back
  #take(data: GraphData, wanted: string): boolean {
    if (this.#giveUp(data, wanted)) return true;
    // A failure stays untaken while what takes over is missing
    const answer = this.requests.take(lacking("force") !== undefined);
    if (!answer) return false;
    if ("error" in answer) {
      this.#layOut(data, "force", {});
      this.#state = { ...this.#state!, wanted };
      this.unusable.found(answer, []);
      return true;
    }
    const drawn = { places: placeNew(data, answer.places) };
    const { before } = this.requests.latest!;
    if (before)
      this.#glideFrom({ ...this.#state!, active: undefined }, before, drawn);
    else this.#layAnew(data, undefined, wanted, new Map(drawn.places));
    this.unusable.found(answer, data.nodes);
    return before === undefined;
  }

  // From where the nodes of `last` are to where they are drawn, around the node that was changed since `before`
  #glideFrom(
    last: State,
    before: GraphData,
    drawn: Arranged,
  ): Map<string, Place> {
    const { glide, state } = glideOf(last, before, drawn, this.#dragged);
    [this.#glide, this.#state, this.#arrived] = [glide, state, true];
    return state.positions;
  }

  // The nodes stay under a layout whose shape says nothing of the edges. Under the others the shape is kept, and what the
  // user looks at stays
  #layOutAgain(
    last: State,
    active: LayoutName,
    data: GraphData,
    options: LayoutOptions,
  ): Places {
    dropGone(this.#dragged, data);
    this.#begun = this.#arrived = true;
    const seen = this.seen(data, true);
    const center = middle(active, data, options.center, last.center);
    const next = { ...last, data, center };
    if (RANKED.has(active)) {
      const drawn = rankedAgain(next, active, options, seen, this.#dragged);
      return this.#glideFrom(next, last.data, drawn);
    }
    const { state, run } = movedOn(last, next, seen, this.#dragged);
    this.#state = state;
    if (run) [this.#run, this.#again] = [run, true];
    return state.positions;
  }

  #layOut(
    data: GraphData,
    name: GraphLayout,
    options: LayoutOptions,
  ): Arrangement {
    const all = laidOut(data, name, options, this.seen(data, false));
    this.#layAnew(data, all.active, all.wanted, all.positions);
    this.#run = all.run;
    this.#state = { ...this.#state!, ...all.said };
    return { positions: all.positions, fit: true };
  }

  #layAnew(
    data: GraphData,
    active: LayoutName | undefined,
    wanted: string,
    positions: Map<string, Place>,
  ): void {
    this.#layout += 1;
    this.#run = this.#glide = undefined;
    this.#aside.isBare = false;
    this.#again = this.#begun = this.#arrived = this.#isStale = false;
    this.#dragged.clear();
    this.unusable.clear();
    const gap = usualGap(positions);
    this.#state = { data, active, wanted, positions, gap, center: [] };
  }
}
