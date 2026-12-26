import { untrack } from "svelte";
import type { Drawing } from "./drawing-types.ts";
import type { Places } from "./layout/place.ts";
import type { PictureOptions } from "./types.ts";

const REASONS = {
  empty: "The graph has no nodes, so there is no picture of it.",
  refused:
    "It is not known what of the graph is to be hidden, so there is no picture of it.",
  unsupported:
    "There is no drawing without WebGL2, so there is no picture of it.",
  failed: "The drawing could not be loaded, so there is no picture of it.",
  lost: "The browser has taken the drawing away for now, so there is no picture of it.",
  gone: "The graph is no longer on the page, so there is no picture of it.",
};

interface Now {
  /** Why there can be none for now */
  readonly no: keyof typeof REASONS | undefined;
  /** Undefined until it shows what is to be seen */
  readonly drawing: Pick<Drawing, "picture"> | undefined;
  /** Of the whole graph */
  readonly places: () => Places;
}

interface Asked {
  readonly options: PictureOptions;
  readonly done: (picture: Blob | Promise<Blob>) => void;
  readonly fail: (reason: Error) => void;
}

/** The pictures that wait until there is a drawing to take them of */
export class PicturesAsked {
  // No state: where the graph goes in the step in which one is asked for, the end of its effects would read those from
  // before that step, and the new one would never be answered
  #waiting: readonly Asked[] = [];
  // Another object for each request, written and never read here: a count would be read as it was then, too
  #asked = $state.raw({});
  #isGone = false;

  /** To be made in a component after the effects that draw: a picture is of what they have drawn */
  constructor(now: () => Now) {
    $effect(() => {
      void this.#asked;
      if (this.#waiting.length > 0) this.#answer(now());
    });
    // Unlike $effect it has begun at once, so that it also ends a graph that is gone before that has
    $effect.pre(() => () => {
      this.#isGone = true;
      this.#refuse("gone");
    });
  }

  // Untracked: an application may ask from an effect of its own
  ask(options: PictureOptions = {}): Promise<Blob> {
    return new Promise((done, fail) => {
      this.#waiting = [...this.#waiting, { options, done, fail }];
      untrack(() => (this.#asked = {}));
      if (this.#isGone) this.#refuse("gone");
    });
  }

  #answer({ no, drawing, places }: Now): void {
    if (no) this.#refuse(no);
    else if (drawing)
      this.#each(({ options, done }) =>
        done(drawing.picture(places(), options)),
      );
  }

  #refuse(why: keyof typeof REASONS): void {
    this.#each(({ fail }) => fail(new Error(REASONS[why])));
  }

  #each(act: (asked: Asked) => void): void {
    untrack(() => {
      const all = this.#waiting;
      this.#waiting = [];
      all.forEach(act);
    });
  }
}
