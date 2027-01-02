// What the application asks of the view, in the order asked. Where the view goes is decided when it is done, by the nodes
// that are there then: until then they may come or go. Only where very many calls wait, the older ones are summed up
// before, by the nodes of that moment. Some of it is done where nobody can look at it: in a view without a size, or one
// that is on its way to it, or on what stands for a layout that has yet to answer. That is owed, and done once more when
// there is a picture to look at.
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

// So many calls to go somewhere wait as they are: an application may ask for nodes that never come again and again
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

const isOfAll = (ask: Ask) => "anew" in ask || "whole" in ask;

// Up to the last call to nodes that are there, as what it comes to, and what was asked for after that
function split(asks: Asks, visible: GraphData): { before: Asks; since: Asks } {
  const end =
    1 + asks.findLastIndex((ask) => "to" in ask && leadsIn(visible, ask.to));
  const { to, zoom } = inGraph(asks.slice(0, end), visible);
  const flight = to === undefined ? [] : [{ to }];
  return {
    before: [...asks.filter(isOfAll), { zoom }, ...flight],
    since: asks.slice(end).filter((ask) => !isOfAll(ask)),
  };
}

// Where too many calls to go somewhere wait: of those to nodes that are not there, only the latest may still be done
function shortened(asks: Asks, visible: () => GraphData): Asks {
  if (asks.filter((ask) => "to" in ask).length <= MOST) return asks;
  const { before, since } = split(asks, visible());
  const latest = new Set<Ask>(since.filter((ask) => "to" in ask).slice(-MOST));
  const kept = since.filter((ask) => "zoom" in ask || latest.has(ask));
  return [...before, ...kept].reduce(add, []);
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
   * `wish`, which was taken, is done in what the drawing shows by now, but for the zoom, which is done here. Answers
   * whether something is asked for again: what is owed from a picture that this one replaced
   */
  did({ drawing, positions, drew }: Shows, wish: Wish, shown: Shown): boolean {
    const isNext = this.#isNext(positions);
    const isSeen = drew();
    if (isSeen && isNext && this.#isAskedAgain(wish)) return true;
    const isMoving = positions.moving !== undefined;
    const done = this.#zoomOrWait(drawing, wish, { isMoving, isSeen });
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

  // What is owed comes before the steps that were taken now, which so wait for it. Not where the view has just gone
  // elsewhere
  #isAskedAgain(wish: Wish): boolean {
    if (isOver(wish) || isNone(this.#inGraph(this.#owed))) return false;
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

  // Answers with what was done. Where nodes move without being shown, a zoom waits for the end, and counts from what the
  // view shows then
  #zoomOrWait(
    drawing: Shows["drawing"],
    wish: Wish,
    { isMoving, isSeen }: { isMoving: boolean; isSeen: boolean },
  ): Asked {
    const { zoom, still } = wish;
    if (zoom === 0) return wish;
    if (still && isMoving) {
      this.#wait(zoom, isSeen);
      return { ...wish, zoom: 0 };
    }
    drawing.zoom(zoom, isJump(wish));
    return wish;
  }

  // Unless the graph is seen, calls to nodes that may yet come wait with the zoom, in their order
  #wait(zoom: number, isSeen: boolean): void {
    const { before, since } = split(this.#taken, this.#visible());
    const steps = before.filter((ask) => "zoom" in ask);
    const waiting = isSeen ? [{ zoom }] : [...steps, ...since];
    this.#taken = before.filter((ask) => !("zoom" in ask));
    this.#now = this.#joined(waiting, this.#now);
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

  // Where no node is there to go to, it stays owed until somebody can look: the nodes may yet come. Steps closer alone
  // are asked for again only in a picture that nobody has seen: in another one they are there as they are
  #again(): void {
    const { to, zoom } = this.#inGraph(this.#owed);
    const isWorth = to !== undefined || (this.#isNew && zoom !== 0);
    if (isWorth) {
      const isAgain = this.#there !== undefined;
      const all = [{ whole: true, isAgain } as const, ...this.#owed];
      this.#now = this.#joined(all, this.#now);
      this.#forget();
    }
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
