// What the application asks of the view. Some of it is done where nobody can look at it: in a view without a size, or
// one that is on its way to it, or on what stands for a layout that has yet to answer. That is owed, and done once more
// when there is a picture to look at.
import type { GraphData } from "./data.ts";
import type { Drawing } from "./drawing-types.ts";
import type { Positions } from "./layout/positions.ts";
import {
  isJump,
  isOne,
  isShown,
  leadsIn,
  NO_WISH,
  type Shown,
  type Wish,
} from "./present.js";

type Asked = Omit<Wish, "still">;

// Some nodes, too, are shown as close as they fit, whatever steps were asked for before
const isWhole = ({ whole, anew, to }: Asked) =>
  whole || anew || (to !== undefined && !isOne(to));

/** What is asked for by now, after `before`, which was overtaken by a graph that is yet to be shown whole */
export function after(before: Asked, now: Asked): Asked {
  if (isWhole(now)) return now;
  return { ...now, to: now.to ?? before.to, zoom: now.zoom + before.zoom };
}

/** What of the stage it reads */
interface Shows {
  readonly drawing: Pick<Drawing, "zoom">;
  readonly positions: Pick<Positions, "awaited" | "layout" | "moving">;
  readonly drew: () => boolean;
}

// None while something else stands for a layout that has yet to answer
const numberOf = ({ awaited, layout }: Shows["positions"]) =>
  awaited === "anew" ? undefined : layout;

const isNone = ({ to, zoom }: Asked) => to === undefined && zoom === 0;
const isOver = ({ to, whole, anew }: Asked) =>
  to !== undefined || whole || anew;

/** What was done where nobody has seen it */
class Owed {
  #all: Asked = NO_WISH;
  // Without the nodes that were not there. They may yet come before anybody looks
  #sure: Asked = NO_WISH;

  get isNone(): boolean {
    return isNone(this.#all) && isNone(this.#sure);
  }

  add(done: Asked, visible: GraphData): void {
    const isThere = leadsIn(visible, done.to);
    const to = isThere ? done.to : undefined;
    this.#sure = after(this.#sure, { ...done, to });
    this.#all = isThere ? this.#sure : after(this.#all, done);
  }

  /** Whether it is for later: nobody can look yet, and the nodes that it leads to may come until then */
  isEarly(visible: GraphData, isHidden: boolean): boolean {
    const { to } = this.#all;
    return isHidden && to !== undefined && !leadsIn(visible, to);
  }

  /** By what is there now */
  by(visible: GraphData): Asked {
    return leadsIn(visible, this.#all.to) ? this.#all : this.#sure;
  }
}

export class Wishes {
  #now: Asked = NO_WISH;
  #owed = new Owed();
  // The picture was shown whole there too
  #isNew = false;
  #picture: number | undefined;
  // In which the last of it was done, and nothing else is shown since: the view is there
  #there: Shown | undefined;

  /** The steps that are asked for */
  get zoom(): number {
    return this.#now.zoom;
  }

  /** Another layout is asked for */
  get isAnew(): boolean {
    return this.#now.anew;
  }

  /** To go to no nodes at all is nothing */
  ask(more: Partial<Asked>): void {
    if (Array.isArray(more.to) && more.to.length === 0) return;
    this.#now = { ...this.#now, ...more };
  }

  /** What is asked for is for whoever takes it, and what is asked for from then on for the next time */
  take(): Asked {
    const now = this.#now;
    this.#now = NO_WISH;
    return now;
  }

  /**
   * This is done in what the drawing shows by now, but for the zoom, which is done here. Answers whether something is
   * asked for again: what is owed from a picture that this one replaced
   */
  did({ drawing, positions, drew }: Shows, now: Wish, shown: Shown): boolean {
    const done = this.#zoomOrWait(drawing, now, positions.moving !== undefined);
    const picture = numberOf(positions);
    const isNext = picture === undefined || picture !== this.#picture;
    this.#picture = picture;
    if (drew()) return this.#settle(isNext && !isOver(done), shown.data);
    this.#owed.add(done, shown.data);
    this.#there = this.#thereIn(shown, done, picture);
    this.#isNew ||= isNext;
    return false;
  }

  // Nowhere in what stands for a layout that has yet to answer, which is behind a notice
  #thereIn(now: Shown, done: Asked, picture?: number): Shown | undefined {
    if (picture === undefined) return undefined;
    return isNone(done) && !isShown(this.#there, now) ? undefined : now;
  }

  // Out of sight, where nodes move without being shown, a zoom waits for the end, and counts from what the view shows
  // then. Answers with what was done
  #zoomOrWait(drawing: Shows["drawing"], now: Wish, isMoving: boolean): Asked {
    const { zoom, still } = now;
    if (zoom === 0) return now;
    if (still && isMoving) {
      this.ask({ zoom: this.zoom + zoom });
      return { ...now, zoom: 0 };
    }
    drawing.zoom(zoom, isJump(now));
    return now;
  }

  #settle(isAsked: boolean, visible: GraphData): boolean {
    const owed = this.#owed.by(visible);
    const isAgain = isAsked && !isNone(owed);
    if (isAgain) this.#now = after(owed, this.#now);
    this.#forget();
    return isAgain;
  }

  /**
   * There is something to look at by now. `isOther`: than what was drawn, and then what is owed is asked for again, after
   * the whole. Where the view was to go to nodes that are not in the `visible` graph by then, it does not, unless
   * the view `isHidden` still: then it may yet. Answers whether there is something to do
   */
  seen(visible: () => GraphData, isOther: boolean, isHidden = false): boolean {
    const isDue = isOther || !this.#owed.isNone;
    if (isOther) this.#again(visible(), isHidden);
    if (!isDue) this.#forget();
    return isDue;
  }

  // Steps closer in a picture that had been seen before are there as they are
  #again(visible: GraphData, isHidden: boolean): void {
    if (this.#owed.isEarly(visible, isHidden)) return;
    const owed = this.#owed.by(visible);
    const { to, zoom } = owed;
    if (leadsIn(visible, to) || (this.#isNew && zoom !== 0))
      this.#now = {
        ...after(owed, this.#now),
        whole: true,
        isAgain: this.#there !== undefined,
      };
    this.#forget();
  }

  #forget(): void {
    this.#owed = new Owed();
    this.#there = undefined;
    this.#isNew = false;
  }

  /** There is another drawing. Zooms were asked for while there was nothing to see */
  begin(): void {
    this.#now = { ...this.#now, zoom: 0 };
    this.#picture = undefined;
    this.#forget();
  }
}
