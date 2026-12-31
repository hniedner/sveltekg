// What the graph waits for, as far as it is shown: nodes on their way, the answer of a layout of the application's own,
// and a layout that is yet to be loaded.
import type { Positions } from "./layout/positions.ts";
import { follow } from "./layout/settle.js";
import type { Stage } from "./stage.ts";

/** Why there is no drawing */
export class Missing {
  #why = $state<"unsupported" | "failed">();
  // The graph for which its first layout, or what its boxes need, could not be loaded. Each change of it is another, and
  // so is one more try
  #refused = $state.raw<unknown>();
  #tries = $state.raw({});
  /** There was none at some time: the text that a user reads instead stays open when there is one again */
  was = $state(false);
  readonly #of: () => readonly unknown[];
  readonly #now = $derived.by(() => [...this.#of(), this.#tries]);

  /** `of`: what makes the graph another one */
  constructor(of: () => readonly unknown[]) {
    this.#of = of;
  }

  get why(): "unsupported" | "failed" | undefined {
    return this.#why ?? (this.#refused === this.#now ? "failed" : undefined);
  }

  /** For good */
  is(why: "unsupported" | "failed"): void {
    this.#why = why;
    this.was = true;
  }

  /** Until the graph is another one */
  isForNow(): void {
    this.#refused = this.#now;
    this.was = true;
  }

  again(): void {
    this.#tries = {};
  }
}

interface Hears {
  /** Unless the browser has taken the drawing away */
  stage(): Stage | undefined;
  lost(): boolean;
  /** What was waited for is there, or is not to be had */
  came(): void;
}

export class Waiting {
  // The nodes are still on their way, which a user who prefers reduced motion is told instead of shown
  moving = $state.raw<Positions["moving"]>();
  // A layout of the application's own has yet to answer
  awaited = $state<Positions["awaited"]>();
  still = $state(false);
  // For what is shown only: the effect that draws never reads it
  isLoading = $state(false);
  readonly #hears: Hears;

  constructor(hears: Hears) {
    this.#hears = hears;
  }

  readonly #settling = $derived.by(
    () => (this.moving ?? this.awaited) !== undefined && !this.#hears.lost(),
  );

  readonly #arranging = $derived(
    this.#settling && (this.awaited ? this.awaited === "anew" : this.still),
  );

  /** The graph is being laid out, which is said instead of shown */
  get arranging(): boolean {
    return this.#arranging;
  }

  get busy(): boolean {
    return this.#settling || this.isLoading;
  }

  came(): void {
    this.#hears.came();
  }

  /** What is on its way since the positions were brought up to date */
  take({ moving, awaited }: Pick<Positions, "moving" | "awaited">): void {
    this.moving = moving;
    this.awaited = awaited;
  }

  /** The drawing is gone */
  end(): void {
    this.moving = this.awaited = undefined;
  }

  /**
   * Moves the nodes while they are on their way; `isAsked`: whether something waited for their end. To be called in a
   * component, after the effect that draws
   */
  follow(isAsked: () => boolean): void {
    // On its own: a style that changes with every frame would take each frame back
    $effect(() => {
      const stage = this.#hears.stage();
      if (!stage || !this.moving) return;
      const { drawing, positions, clock } = stage;
      return follow(positions, clock, (places, done, runOf) => {
        // Behind the notice only the end is to be seen
        if (done || !this.still) drawing.place(places, done, this.still, runOf);
        if (!done) return;
        this.moving = undefined;
        if (isAsked()) this.came();
      });
    });
  }
}
