// What the graph waits for: nodes on their way, the answer of a layout of the application's own, and a layout that is yet
// to be loaded, for which the last picture stays.
import { DEV } from "esm-env";
import { resolve } from "./layout/auto.js";
import { fetched, type Part } from "./layout/loaded.js";
import type { Positions } from "./layout/positions.ts";
import { follow } from "./layout/settle.js";
import type { Stage } from "./stage.ts";
import type {
  GraphLayout,
  LayoutFunction,
  LayoutOptions,
  ResolvedLayout,
} from "./types.ts";

/** What the first picture is laid out by, unless that is a layout of the application's own */
export const firstOf = (
  data: Parameters<typeof resolve>[0],
  layout: GraphLayout | LayoutFunction,
  options: LayoutOptions,
): ResolvedLayout | undefined =>
  typeof layout === "function" ? undefined : resolve(data, layout, options);

interface Hears {
  /** Unless the browser has taken the drawing away */
  stage(): Stage | undefined;
  lost(): boolean;
  /** What was waited for is there */
  came(): void;
  /** It could not be loaded: the next change asks again. `isBare`: what stands for it is behind a notice */
  failed(isBare: boolean): void;
}

export class Waiting {
  // The nodes are still on their way, which a user who prefers reduced motion is told instead of shown
  moving = $state.raw<Positions["moving"]>();
  // A layout of the application's own has yet to answer
  awaited = $state<Positions["awaited"]>();
  still = $state(false);
  #isLoading = $state(false);
  // By the latest changes; what arrives for an earlier one draws nothing
  #wanted: Part | undefined;
  readonly #asked: Partial<Record<Part, boolean>> = {};
  readonly #hears: Hears;

  /** To be made in a component */
  constructor(hears: Hears) {
    this.#hears = hears;
    $effect.pre(() => () => {
      this.#wanted = undefined;
    });
  }

  get isLoading(): boolean {
    return this.#isLoading;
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
    return this.#settling || this.#isLoading;
  }

  /** What is on its way since the positions were brought up to date */
  take({ moving, awaited }: Pick<Positions, "moving" | "awaited">): void {
    this.moving = moving;
    this.awaited = awaited;
  }

  /** Whether there is a layout to wait for, which is then asked for */
  holds(part: Part | undefined): boolean {
    this.#wanted = part;
    this.#isLoading = part !== undefined;
    if (part && !this.#asked[part]) this.#ask(part);
    return part !== undefined;
  }

  #ask(part: Part): void {
    this.#asked[part] = true;
    void fetched(part).then(
      () => this.#answered(part),
      (error: unknown) => this.#answered(part, { error }),
    );
  }

  #answered(part: Part, failure?: { readonly error: unknown }): void {
    this.#asked[part] = false;
    if (this.#wanted !== part) return;
    if (failure) this.#failed(failure.error);
    else this.#hears.came();
  }

  #failed(error: unknown): void {
    const isBare = this.awaited === "anew";
    this.#wanted = this.awaited = undefined;
    this.#isLoading = false;
    this.#hears.failed(isBare);
    if (DEV) console.error("SvelteKG: a layout could not be loaded.", error);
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
        if (isAsked()) this.#hears.came();
      });
    });
  }
}
