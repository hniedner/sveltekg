// What the application asks of the view, in the order asked. Which nodes are there is looked up only when it is done: until
// then they may come or go. Some of it is done where nobody can look at it: in a view without a size, or one that is on
// its way to it, or on what stands for a layout that has yet to answer. That is owed, and done once more when there is a
// picture to look at.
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

/** One thing that is asked for, each as in {@link Wish} */
export type Ask =
  | Readonly<{ anew: true }>
  | Readonly<{ whole: true; isAgain?: boolean }>
  | Readonly<{ zoom: number }>
  | Readonly<{ to: Wish["to"] }>;
type Asks = readonly Ask[];

// So many calls to go somewhere are kept: an application may ask for nodes that never come again and again
const MOST = 10;

function addSteps(asks: Asks, zoom: number): Asks {
  const last = asks.at(-1);
  if (!last || !("zoom" in last)) return [...asks, { zoom }];
  return [...asks.slice(0, -1), { zoom: last.zoom + zoom }];
}

// The whole graph takes the place of all that was asked for before, but for another layout
function add(asks: Asks, more: Ask): Asks {
  if ("anew" in more) return [more];
  if ("whole" in more) return [...asks.filter((ask) => "anew" in ask), more];
  return "zoom" in more ? addSteps(asks, more.zoom) : [...asks, more];
}

// Without the oldest calls to go somewhere, where there are too many, but with the last one to nodes that are there
function shortened(asks: Asks, visible: () => GraphData): Asks {
  const goes = asks.filter((ask) => "to" in ask);
  if (goes.length <= MOST) return asks;
  const there = goes.findLast(({ to }) => leadsIn(visible(), to));
  const others = goes.filter((ask) => ask !== there);
  const over = new Set<Ask>(others.slice(0, 1 - MOST));
  return asks.filter((ask) => !over.has(ask)).reduce(add, []);
}

// What comes of it in this graph. The view goes to the last nodes that are there, and to others not at all
const inGraph = (asks: Asks, visible: GraphData): Asked =>
  asks.reduce<Asked>((now, ask) => {
    if ("zoom" in ask) return { ...now, zoom: now.zoom + ask.zoom };
    if (!("to" in ask)) return { ...now, ...ask };
    const { to } = ask;
    if (!leadsIn(visible, to)) return now;
    // Some nodes are shown as close as they fit, whatever steps were asked for before
    return { ...now, to, zoom: isOne(to) ? now.zoom : 0 };
  }, NO_WISH);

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

export class Wishes {
  readonly #visible: () => GraphData;
  #now: Asks = [];
  // Taken, and not yet said to be done
  #taken: Asks = [];
  // Done where nobody has seen it, since the graph was last shown whole
  #owed: Asks = [];
  // The picture was shown whole there too
  #isNew = false;
  #picture: number | undefined;
  // In which the last of it was done, and nothing else is shown since: the view is there
  #there: Shown | undefined;

  /** `visible`: the graph of now, without what is hidden */
  constructor(visible: () => GraphData) {
    this.#visible = visible;
  }

  /** The steps that are asked for */
  get zoom(): number {
    return this.#inGraph(this.#now).zoom;
  }

  /** Another layout is asked for */
  get isAnew(): boolean {
    return this.#now.some((ask) => "anew" in ask);
  }

  ask(more: Ask): void {
    this.#now = this.#joined(this.#now, [more]);
  }

  /** What is asked for is for whoever takes it, and what is asked for from then on for the next time */
  take(): Asked {
    this.#taken = this.#now;
    this.#now = [];
    return this.#inGraph(this.#taken);
  }

  #inGraph(asks: Asks): Asked {
    return inGraph(asks, this.#visible());
  }

  #joined(asks: Asks, more: Asks): Asks {
    return shortened(more.reduce(add, asks), this.#visible);
  }

  /**
   * This is done in what the drawing shows by now, but for the zoom, which is done here. Answers whether something is
   * asked for again: what is owed from a picture that this one replaced
   */
  did({ drawing, positions, drew }: Shows, now: Wish, shown: Shown): boolean {
    const isNext = this.#isNext(positions);
    const isSeen = drew();
    if (isSeen && isNext && this.#isAskedAgain(now)) return true;
    const done = this.#zoomOrWait(drawing, now, positions.moving !== undefined);
    if (isSeen) this.#forget();
    else this.#owe(shown, done, isNext);
    this.#taken = [];
    return false;
  }

  // Whether it is another picture than before
  #isNext(positions: Shows["positions"]): boolean {
    const before = this.#picture;
    this.#picture = numberOf(positions);
    return this.#picture === undefined || this.#picture !== before;
  }

  // Before the steps that were taken now, which so wait for it. Not where the view has just gone elsewhere
  #isAskedAgain(now: Wish): boolean {
    if (isOver(now) || isNone(this.#inGraph(this.#owed))) return false;
    const before = this.#joined(this.#owed, this.#taken);
    this.#now = this.#joined(before, this.#now);
    this.#taken = [];
    this.#forget();
    return true;
  }

  // The whole graph is not owed: it is there, or is shown before what is
  #owe(shown: Shown, done: Asked, isNext: boolean): void {
    this.#owed = this.#joined(this.#owed, this.#taken).filter(
      (ask) => "to" in ask || "zoom" in ask,
    );
    this.#there = this.#thereIn(shown, done);
    this.#isNew ||= isNext;
  }

  // Nowhere in what stands for a layout that has yet to answer, which is behind a notice
  #thereIn(now: Shown, done: Asked): Shown | undefined {
    if (this.#picture === undefined) return undefined;
    return isNone(done) && !isShown(this.#there, now) ? undefined : now;
  }

  // Out of sight, where nodes move without being shown, a zoom waits for the end, and counts from what the view shows
  // then. Answers with what was done
  #zoomOrWait(drawing: Shows["drawing"], now: Wish, isMoving: boolean): Asked {
    const { zoom, still } = now;
    if (zoom === 0) return now;
    if (still && isMoving) {
      this.#taken = this.#taken.filter((ask) => !("zoom" in ask));
      this.#now = this.#joined([{ zoom }], this.#now);
      return { ...now, zoom: 0 };
    }
    drawing.zoom(zoom, isJump(now));
    return now;
  }

  /**
   * There is something to look at by now, or a layout has answered while the view is hidden. `isOther`: than what was
   * drawn, and then what is owed is asked for again, after the whole. Answers whether there is something to do
   */
  seen(isOther: boolean): boolean {
    const isDue = isOther || this.#owed.length > 0;
    if (isOther) this.#again();
    if (!isDue) this.#forget();
    return isDue;
  }

  // Steps closer in a picture that had been seen before are there as they are. Where no node is there to go to, it stays
  // owed until somebody can look: the nodes may yet come
  #again(): void {
    const { to, zoom } = this.#inGraph(this.#owed);
    if (to === undefined && !(this.#isNew && zoom !== 0)) return;
    const whole = { whole: true, isAgain: this.#there !== undefined } as const;
    this.#now = this.#joined([whole, ...this.#owed], this.#now);
    this.#forget();
  }

  #forget(): void {
    this.#owed = [];
    this.#there = undefined;
    this.#isNew = false;
  }

  /** There is another drawing. Zooms were asked for while there was nothing to see */
  begin(): void {
    this.#now = this.#now.filter((ask) => !("zoom" in ask));
    this.#taken = [];
    this.#picture = undefined;
    this.#forget();
  }
}
