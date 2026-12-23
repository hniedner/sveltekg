// What the application asks of the view. Some of it is done in a picture that is replaced before anybody has looked at
// it: then it is done once more in the next one.
import type { Drawing } from "./drawing-types.ts";
import { NO_WISH, type Wish } from "./present.js";

type Asked = Omit<Wish, "still">;

/** What is asked for by now, after `before`, which was overtaken by a graph that is yet to be shown whole */
export function after(before: Asked, now: Asked): Asked {
  if (now.whole || now.anew) return now;
  return { ...now, to: now.to ?? before.to, zoom: now.zoom + before.zoom };
}

export class Wishes {
  #now: Asked = NO_WISH;
  // In the picture that is shown
  #done: Asked = NO_WISH;
  #picture: number | undefined;

  /** The steps that are asked for */
  get zoom(): number {
    return this.#now.zoom;
  }

  ask(more: Partial<Asked>): void {
    this.#now = { ...this.#now, ...more };
  }

  /** What is asked for is for whoever takes it, and what is asked for from then on for the next time */
  take(): Asked {
    const now = this.#now;
    this.#now = NO_WISH;
    return now;
  }

  /**
   * Out of sight, where nodes move without being shown, a zoom waits for the end, and counts from what the view shows
   * then. Answers with what was done
   */
  zoomOrWait(
    drawing: Pick<Drawing, "zoom">,
    now: Wish,
    isMoving: boolean,
  ): Asked {
    const { zoom, still } = now;
    if (zoom === 0) return now;
    if (still && isMoving) {
      this.ask({ zoom: this.zoom + zoom });
      return { ...now, zoom: 0 };
    }
    drawing.zoom(zoom, still);
    return now;
  }

  /** This was done in a picture with this number, or without one while the graph has yet to be laid out */
  did(now: Asked, picture: number | undefined): void {
    const isNext = this.#picture !== undefined && this.#picture !== picture;
    this.#done = isNext ? now : after(this.#done, now);
    this.#picture = picture;
  }

  /** The picture is about to be replaced: what was done in it is asked for again */
  again(): void {
    this.#now = after(this.#done, this.#now);
    this.#done = NO_WISH;
  }

  /** There is another drawing. Zooms were asked for while there was nothing to see */
  begin(): void {
    this.#now = { ...this.#now, zoom: 0 };
    this.#done = NO_WISH;
    this.#picture = undefined;
  }
}
