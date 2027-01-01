import type { Under } from "./drawing-types.ts";
import type { GraphEdge, GraphNode, MenuPoint } from "./types.ts";

type Press = MouseEvent | TouchEvent;

// How long a finger stays for a menu, in milliseconds
const LONG = 500;

/** Where in the window it is; of a finger that is lifted, where that was */
export const pointOf = (event: Press): MenuPoint => {
  const { clientX: x, clientY: y } =
    "touches" in event ? (event.touches[0] ?? event.changedTouches[0]) : event;
  return { x, y };
};

const isFinger = (event: Press) =>
  "touches" in event && event.touches.length === 1;

// Of fingers that come down
const areBeside = (event: Press) =>
  "touches" in event && event.touches.length > event.changedTouches.length;

/** Tells the application of a menu, if it listens to one for what is there */
export type Tell = ((at: MenuPoint) => void) | undefined;

/** What the application listens to */
export interface Menus {
  readonly node: ((node: GraphNode, at: MenuPoint) => void) | undefined;
  readonly edge: ((edge: GraphEdge, at: MenuPoint) => void) | undefined;
  readonly background: Tell;
}

const about = <Thing>(
  tell: ((thing: Thing, at: MenuPoint) => void) | undefined,
  thing: Thing,
): Tell => tell && ((at) => tell(thing, at));

// On a line beside a dot it is the dot's, or in the middle of the line the line's, and the other's where that has none
const isOfLine = ({ line }: Under, menus: Menus): boolean =>
  line !== undefined && !!menus.edge && (line.isMiddle || !menus.node);

// None once the line has gone
const lineMenuOf = ({ line }: Under, menus: Menus): Tell =>
  line?.edge && about(menus.edge, line.edge);

const ownMenuOf = ({ node, edge }: Under, menus: Menus): Tell =>
  node ? about(menus.node, node) : edge && about(menus.edge, edge);

const isOn = ({ node, edge, isBeside }: Under): boolean =>
  !isBeside && (node ?? edge) !== undefined;

/** The menu that a press there asks for. Beside a dot or a line that has none it is that of the background */
export function menuOf(under: Under, menus: Menus): Tell {
  if (isOfLine(under, menus)) return lineMenuOf(under, menus);
  const own = ownMenuOf(under, menus);
  return own ?? (isOn(under) ? undefined : menus.background);
}

/** A press on the drawing that asks for a menu: with the secondary button, as the browser says, or with a finger that stays */
export class MenuPress {
  #waiting: ReturnType<typeof setTimeout> | undefined;
  #asked = false;
  #secondary = false;
  #cancelled = false;
  #untold: (() => void) | undefined;

  /** It has asked for one */
  get isMenu(): boolean {
    return this.#asked;
  }

  /** The press is not one that clicks or drags */
  get isOther(): boolean {
    return this.#asked || this.#secondary || this.#cancelled;
  }

  /** It moves nothing, or not yet: a finger trembles while it stays */
  get isStill(): boolean {
    return this.isOther || this.#waiting !== undefined;
  }

  down(event: Press, tell: Tell): void {
    this.end();
    this.#asked = false;
    this.#secondary = "button" in event && event.button !== 0;
    // A finger beside one by which the page scrolls does not take that back
    this.#cancelled &&= areBeside(event);
    if (!tell || !isFinger(event)) return;
    const point = pointOf(event);
    this.#waiting = setTimeout(() => this.#ask(tell, point), LONG);
  }

  /** `press` is to hear of it: at once, or where it `waits`, as it may yet be the page's, when it is known not to be */
  tell(press: () => void, waits: boolean): void {
    this.#untold = press;
    if (!waits) this.taken();
  }

  /** It is known by now to be for the drawing */
  taken(): void {
    this.#untold?.();
    this.#untold = undefined;
  }

  /** The browser is about to open its own menu, also for a primary press, as a Mac does with Ctrl */
  menu(event: Press, tell: Tell): void {
    this.#secondary = true;
    this.taken();
    if (!tell) return;
    event.preventDefault();
    if (!this.#asked) this.#ask(tell, pointOf(event));
  }

  #ask(tell: NonNullable<Tell>, at: MenuPoint): void {
    this.end();
    this.#asked = true;
    this.taken();
    tell(at);
  }

  /** The browser has taken the finger, to scroll the page: it is lifted later where nothing was pressed */
  cancel(): void {
    this.end();
    this.#cancelled = true;
  }

  /** The finger moves on, is lifted or gets another beside it, or the drawing goes */
  end(): void {
    clearTimeout(this.#waiting);
    this.#waiting = undefined;
  }
}
