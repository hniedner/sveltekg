// Which layout an update is given: what is asked for, or while that is not there one that is, so that the drawing always
// shows the data of now. That a layout is on its way, or was asked for in vain, is plain state: nothing wakes by it.
import { DEV } from "esm-env";
import { untrack } from "svelte";
import type { Sized } from "./box/drawn.ts";
import { roomOf } from "./box/room.js";
import type { Sizer } from "./box/sizer.ts";
import type { BoxStyles } from "./box/styles.ts";
import { TOOLS } from "./box/tools.js";
import type { GraphData } from "./data.ts";
import { resolve } from "./layout/auto.js";
import { fetched, lacking, loaded, type Part } from "./layout/loaded.js";
import type { Positions } from "./layout/positions.ts";
import { moveOn, NO_WISH, present, type Shown, type View } from "./present.js";
import type { Stage } from "./stage.ts";
import type {
  GraphLayout,
  LayoutFunction,
  LayoutOptions,
  ResolvedLayout,
} from "./types.ts";
import type { Waiting } from "./waiting.svelte.ts";
import type { Wishes } from "./wishes.ts";

/** A layout with its options, as an update is given them */
export interface Turn {
  readonly layout: GraphLayout | LayoutFunction;
  readonly options: LayoutOptions;
}

interface Wanted {
  readonly part: Part;
  readonly turn: Turn;
}

export interface Update {
  /** Undefined where nothing can be drawn: not yet, or never */
  readonly shown?: Shown;
  /** What is asked for is on its way */
  readonly isHeld: boolean;
  /** There is no picture, nor will there be one: what it needs could not be loaded */
  readonly isFailed?: boolean;
}

const valuesOf = ({ hierarchyTypes, direction, center }: LayoutOptions) =>
  JSON.stringify([hierarchyTypes, direction, center]);

const isSame = (one: Turn, other: Turn) =>
  one.layout === other.layout &&
  valuesOf(one.options) === valuesOf(other.options);

// What is to be seen, and which of its nodes are boxes
type Seeing = Pick<View, "data" | "visible" | "styles"> & {
  readonly boxes: BoxStyles;
};

export class Turns {
  readonly #waiting: Waiting;
  readonly #wishes: Wishes;
  // What is on its way for the latest changes, and what could not be loaded
  #wanted: Wanted | undefined;
  #refused: { readonly turn: Turn; readonly parts: Set<Part> } | undefined;
  readonly #asked: Partial<Record<Part, boolean>> = {};
  // What the last update that drew was given, and the last built-in layout that the nodes stood in. Both outlast a
  // drawing that is gone with its data for a moment
  #drawn: Turn | undefined;
  #stood: ResolvedLayout | undefined;
  #sizer: Sizer | undefined;
  // What was drawn last, which goes on where what boxes need cannot be loaded
  #last: { readonly turn: Turn; readonly view: Seeing } | undefined;
  // For which the file of the boxes was asked for in vain
  #without: { readonly boxes: BoxStyles; readonly turn: Turn } | undefined;

  constructor(waiting: Waiting, wishes: Wishes) {
    this.#waiting = waiting;
    this.#wishes = wishes;
  }

  /** Asks for the layout of the first picture, beside the drawing */
  ahead(data: GraphData, turn: Turn): void {
    const { layout, options } = turn;
    if (typeof layout === "function") return;
    this.#wait(lacking(resolve(data, layout, options)), turn);
  }

  /** Brings the drawing to the data of now. While what is asked for is on its way, all that is wished for waits */
  draw(
    stage: Stage,
    turn: Turn,
    view: Seeing,
    shown: Shown | undefined,
    isStill: () => boolean,
  ): Update {
    const { drawing, positions } = stage;
    const { draws, isHeld } = this.#planned(positions, view, turn);
    if (!draws) return this.#stayed(stage, shown, isHeld, isStill);
    this.#last = { turn: draws, view };
    this.#waiting.still = isStill();
    // Taken before: what is drawn may have the application ask for more, which is for the next time
    const wish = isHeld ? NO_WISH : this.#wishes.take();
    const done = { ...wish, still: untrack(() => this.#waiting.still) };
    const { layout, options: layoutOptions } = draws;
    const styles = this.#measured(stage, view);
    const all = { ...view, styles, layout, layoutOptions };
    const next = present(drawing, positions, shown, all, { ...done, zoom: 0 });
    this.#took(positions);
    if (typeof turn.layout === "function")
      this.#owe(positions.missing, turn, isHeld);
    if (this.#wishes.did(stage, done, next)) this.#waiting.came();
    return { shown: next, isHeld };
  }

  // No picture without its boxes: what they need is waited for first
  #planned(
    positions: Positions,
    { data, boxes }: Pick<Seeing, "data" | "boxes">,
    turn: Turn,
  ) {
    const part = boxes.isAny ? lacking("boxes") : undefined;
    if (!part) return this.#plan(positions, data, turn);
    return { draws: undefined, isHeld: this.#askForBoxes(part, boxes, turn) };
  }

  #wasInVain(boxes: BoxStyles, turn: Turn): boolean {
    const last = this.#without;
    return last?.boxes === boxes && isSame(last.turn, turn);
  }

  // Once for the same graph and layout, unless it is to be laid out anew: a wish of the view does not ask again
  #askForBoxes(part: Part, boxes: BoxStyles, turn: Turn): boolean {
    const isAsked = this.#wishes.isAnew || !this.#wasInVain(boxes, turn);
    const isHeld = isAsked && this.#wait(part, turn);
    if (!isHeld) {
      this.#refused?.parts.delete(part);
      this.#without = { boxes, turn };
    }
    return isHeld;
  }

  // Nothing new is drawn. A picture that waits for the answer of its layout still takes that, and on one that waits for
  // nothing what is asked of the view is done all the same
  #stayed(
    stage: Stage,
    shown: Shown | undefined,
    isHeld: boolean,
    isStill: () => boolean,
  ): Update {
    if (isHeld || !shown) return { isHeld, isFailed: !isHeld };
    const last = this.#last;
    if (last && stage.positions.awaited)
      return this.draw(stage, last.turn, last.view, shown, isStill);
    this.#moveOn(stage, shown, isStill());
    return { isHeld };
  }

  #moveOn(stage: Stage, shown: Shown, still: boolean): void {
    const wish = { ...this.#wishes.take(), still };
    moveOn(stage.drawing, shown, wish);
    if (this.#wishes.did(stage, wish, shown)) this.#waiting.came();
  }

  // The boxes in the font of now, and what the application's layout is told
  #measured(
    { drawing, positions, sides }: Stage,
    { data, styles, boxes }: Seeing,
  ): View["styles"] {
    const measured = this.#sized(drawing, data, boxes);
    positions.unusable.ofLook = measured?.issues ?? [];
    const sized = measured?.isAny ? measured : undefined;
    positions.requests.room = roomOf(data, boxes, sides(), sized);
    return { ...styles, sized };
  }

  #sized(
    drawing: Stage["drawing"],
    data: GraphData,
    boxes: BoxStyles,
  ): Sized | undefined {
    if (!boxes.isAny) return undefined;
    this.#sizer ??= new (loaded("boxes").Sizer)(TOOLS);
    return this.#sizer.measure(data, boxes, drawing.ruler());
  }

  #took(positions: Positions): void {
    this.#waiting.take(positions);
    this.#stood = positions.active ?? this.#stood;
  }

  // The application's own layout may have failed only now, or answered before `force` that it waited for was there
  #owe(part: Part | undefined, turn: Turn, isHeld: boolean): void {
    if (!this.#wait(part, turn) && isHeld) this.#waiting.came();
  }

  // The first of these that lacks nothing: what is asked for, what the last update was given, the layout the nodes
  // stand in
  #plan(
    positions: Positions,
    data: GraphData,
    turn: Turn,
  ): { readonly draws: Turn | undefined; readonly isHeld: boolean } {
    const { isAnew } = this.#wishes;
    const part = this.#lacked(positions, data, turn, isAnew);
    const isHeld = this.#wait(part, turn);
    // A layout of the application's own stands for itself while `force` is missing
    const isThere = !part || typeof turn.layout === "function";
    const draws = isThere
      ? turn
      : this.#standIn(positions, data, turn.options, isAnew && !isHeld);
    this.#keep(positions, turn, draws);
    return { draws, isHeld };
  }

  #keep(positions: Positions, turn: Turn, draws: Turn | undefined): void {
    this.#drawn = draws ?? this.#drawn;
    // Nothing is loaded for a layout that stands in
    positions.isForceRefused = draws !== turn || this.#isRefused("force", turn);
  }

  #lacked(
    positions: Positions,
    data: GraphData,
    { layout, options }: Turn,
    isAnew: boolean,
  ): Part | undefined {
    if (typeof layout === "function") return positions.missing;
    return positions.needs(data, layout, options, isAnew);
  }

  #standIn(
    positions: Positions,
    data: GraphData,
    options: LayoutOptions,
    isAnew: boolean,
  ): Turn | undefined {
    const stood = this.#stood && { layout: this.#stood, options };
    return [this.#drawn, stood].find(
      (one) => one && !positions.needs(data, one.layout, one.options, isAnew),
    );
  }

  // What was refused for another turn is forgotten
  #isRefused(part: Part | undefined, turn: Turn): boolean {
    if (this.#refused && !isSame(this.#refused.turn, turn))
      this.#refused = undefined;
    return !!part && !!this.#refused?.parts.has(part);
  }

  // Asks for `part`, unless that was in vain for the same. Answers whether it is on its way
  #wait(part: Part | undefined, turn: Turn): boolean {
    const isRefused = this.#isRefused(part, turn);
    const wanted = part && !isRefused ? { part, turn } : undefined;
    this.#want(wanted);
    if (wanted) this.#ask(wanted.part);
    return wanted !== undefined;
  }

  #want(wanted: Wanted | undefined): void {
    this.#wanted = wanted;
    this.#waiting.isLoading = wanted !== undefined;
  }

  /** What could not be loaded is asked for again */
  forgive(): void {
    this.#refused = undefined;
  }

  /** The drawing is gone: what arrives now does nothing */
  end(): void {
    this.#last = undefined;
    this.#want(undefined);
  }

  #ask(part: Part): void {
    if (this.#asked[part]) return;
    this.#asked[part] = true;
    void fetched(part).then(
      () => this.#answered(part),
      (error: unknown) => this.#answered(part, { error }),
    );
  }

  #answered(part: Part, failure?: { readonly error: unknown }): void {
    this.#asked[part] = false;
    const wanted = this.#wanted;
    if (wanted?.part !== part) return;
    this.#want(undefined);
    if (failure) this.#refuse(wanted, failure.error);
    this.#waiting.came();
  }

  #refuse({ part, turn }: Wanted, error: unknown): void {
    // Under the same turn, as `auto`, other data may have needed another one
    const parts = this.#refused?.parts ?? [];
    this.#refused = { turn, parts: new Set([...parts, part]) };
    const what = part === "boxes" ? "what boxes need" : "a layout";
    if (DEV) console.error(`SvelteKG: ${what} could not be loaded.`, error);
  }
}
