// What the application asks of the view, in the order asked. A call to go to nodes that are there takes the place of the
// calls before it. One to nodes that are not there waits beside it, as they may come before it is done. Some of it is done
// where nobody can look at it: in a view without a size, or one that is on its way to it, or on what stands for a layout
// that has yet to answer. That is owed, and done once more when there is a picture to look at.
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

/** A call to go to nodes that are not there, and the steps that were asked for before it */
type Late = Readonly<Required<Pick<Wish, "to" | "zoom">>>;

/** What is asked for by now, and after it the calls to nodes that may yet come */
interface Asks extends Asked {
  readonly late: readonly Late[];
  /** Some nodes were to be shown as close as they fit: steps from before that are over */
  readonly isFit: boolean;
}
const NOTHING: Asks = { ...NO_WISH, late: [], isFit: false };

// So many of them wait: an application may ask for nodes that never come again and again
const MOST = 10;

const moved = (late: readonly Late[], by: number) =>
  late.map(({ to, zoom }) => ({ to, zoom: zoom + by }));

const isOfAll = ({ whole, anew }: Asked) => whole || anew;

/** What is asked for by `before`, and then by `now`. The whole takes the place of all before but another layout */
function after(before: Asks, now: Asks): Asks {
  if (isOfAll(now)) return { ...now, anew: now.anew || before.anew };
  const steps = now.isFit ? 0 : before.zoom;
  const { to, late } = now.to === undefined ? before : { ...now, late: [] };
  return {
    ...before,
    to,
    isFit: [before, now].some(({ isFit }) => isFit),
    zoom: steps + now.zoom,
    late: [...late, ...moved(now.late, steps)].slice(-MOST),
  };
}

// A call to nodes that have come takes the place of those before it. One after the other: each may end the steps so far
function withCome(asks: Asks, visible: GraphData): Asks {
  const at = asks.late.findIndex(({ to }) => leadsIn(visible, to));
  const come = asks.late[at];
  if (!come) return asks;
  const { to, zoom } = come;
  const late = moved(asks.late.slice(at + 1), -zoom);
  const since = { to, zoom: asks.zoom - zoom, late, isFit: !isOne(to) };
  const now = after({ ...asks, zoom }, { ...NOTHING, ...since });
  return withCome(now, visible);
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
const isOver = (asked: Asked) => asked.to !== undefined || isOfAll(asked);

export class Wishes {
  readonly #visible: () => GraphData;
  #now = NOTHING;
  // Taken, and not yet said to be done
  #taken = NOTHING;
  // Done where nobody has seen it, since the graph was last shown whole
  #owed = NOTHING;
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
    return this.#now.zoom;
  }

  /** Another layout is asked for */
  get isAnew(): boolean {
    return this.#now.anew;
  }

  /** To go to no nodes at all is nothing */
  ask({ to, ...more }: Partial<Asked>): void {
    const isCall = to !== undefined && (isOne(to) || to.length > 0);
    const late = isCall ? [{ to, zoom: 0 }] : [];
    const before = withCome(this.#now, this.#visible());
    this.#now = after(before, { ...NOTHING, ...more, late });
  }

  /** What is asked for is for whoever takes it, and what is asked for from then on for the next time */
  take(): Asked {
    this.#taken = withCome(this.#now, this.#visible());
    this.#now = NOTHING;
    return this.#here(this.#taken);
  }

  // Without nodes that are gone by now
  #here({ to, whole, anew, zoom, isAgain }: Asks): Asked {
    const isHere = leadsIn(this.#visible(), to);
    return { to: isHere ? to : undefined, whole, anew, zoom, isAgain };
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
    this.#taken = NOTHING;
    return false;
  }

  // Whether it is another picture than before
  #isNext(positions: Shows["positions"]): boolean {
    const before = this.#picture;
    this.#picture = numberOf(positions);
    return this.#picture === undefined || this.#picture !== before;
  }

  // What is owed, in the graph of now
  #due(): Asked {
    this.#owed = withCome(this.#owed, this.#visible());
    return this.#here(this.#owed);
  }

  // What is owed comes before the steps that were taken now, which so wait for it. Not where the view has just gone
  // elsewhere
  #isAskedAgain(wish: Wish): boolean {
    if (isOver(wish) || isNone(this.#due())) return false;
    this.#now = after(after(this.#owed, this.#taken), this.#now);
    this.#taken = NOTHING;
    this.#forget();
    return true;
  }

  // The whole graph is not owed: it is there, or is shown before what is
  #owe(shown: Shown, done: Asked, isNext: boolean): void {
    const before = withCome(this.#owed, this.#visible());
    const { to, zoom, late, isFit } = after(before, this.#taken);
    this.#owed = { ...NOTHING, to, zoom, late, isFit };
    // Nowhere in what stands for a layout that has yet to answer, which is behind a notice
    const isThere = !isNone(done) || isShown(this.#there, shown);
    this.#there = this.#picture !== undefined && isThere ? shown : undefined;
    this.#isNew ||= isNext;
  }

  // Where nodes move without being shown, a zoom waits for the end, and counts from what the view shows then. Where nobody
  // looks, calls to nodes that may yet come wait with it, in their order. Answers with what was done
  #zoomOrWait(
    drawing: Shows["drawing"],
    wish: Wish,
    { isMoving, isSeen }: { isMoving: boolean; isSeen: boolean },
  ): Asked {
    const { zoom, still } = wish;
    if (zoom === 0) return wish;
    if (still && isMoving) {
      const late = isSeen ? [] : this.#taken.late;
      this.#now = after({ ...NOTHING, zoom, late }, this.#now);
      this.#taken = { ...this.#taken, zoom: 0, late: [] };
      return { ...wish, zoom: 0 };
    }
    drawing.zoom(zoom, isJump(wish));
    return wish;
  }

  /**
   * There is something to look at by now, or a layout has answered while the view is hidden. `isOther`: than what was
   * drawn, and then what is owed is asked for again, after the whole. Answers whether there is something to do
   */
  seen(isOther: boolean): boolean {
    const { late } = this.#owed;
    const isDue = isOther || !isNone(this.#owed) || late.length > 0;
    if (isOther) this.#again();
    if (!isDue) this.#forget();
    return isDue;
  }

  // Where no node is there to go to, it stays owed until somebody can look: the nodes may yet come. Steps closer alone
  // are asked for again only in a picture that nobody has seen: in another one they are there as they are
  #again(): void {
    const { to, zoom } = this.#due();
    const isWorth = to !== undefined || (this.#isNew && zoom !== 0);
    if (isWorth) {
      const isAgain = this.#there !== undefined;
      const whole = { ...NOTHING, whole: true, isAgain };
      this.#now = after(after(whole, this.#owed), this.#now);
      this.#forget();
    }
  }

  #forget(): void {
    this.#owed = NOTHING;
    this.#there = undefined;
    this.#isNew = false;
  }

  /** There is another drawing. Zooms were asked for while there was nothing to see */
  begin(): void {
    const late = this.#now.late.map(({ to }) => ({ to, zoom: 0 }));
    this.#now = { ...this.#now, zoom: 0, late };
    this.#taken = NOTHING;
    this.#picture = undefined;
    this.#forget();
  }
}
