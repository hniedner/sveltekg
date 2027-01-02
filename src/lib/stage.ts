import { DEV } from "esm-env";
import { untrack } from "svelte";
import { quiet, textIn, typeKeyOf, type GraphData } from "./data.js";
import { dragging } from "./drag.js";
import type { Drawing, DrawingEvents, Under } from "./drawing-types.ts";
import type { Positions } from "./layout/positions.ts";
import { sidesOf, type Seen } from "./layout/seen.js";
import type { Clock } from "./layout/settle.ts";
import { lettersOf } from "./legible.js";
import { MenuPress, pointOf, type Tell } from "./menu-press.js";
import { ownedBy } from "./own.js";
import type { Pointer } from "./pointer.ts";
import {
  framesOf,
  hasOwnHeight,
  LAID_FOR,
  sizing,
  type Rested,
} from "./sizing.js";
import type {
  GraphLayout,
  GraphNode,
  LayoutFunction,
  LayoutOptions,
} from "./types.ts";

/** The drawing and where its nodes stand, once the library is loaded */
export interface Stage {
  readonly drawing: Drawing;
  readonly positions: Positions;
  /** To be called when something was drawn. Answers whether it can be looked at, or something else will take its place */
  readonly drew: () => boolean;
  /** For what moves there: it rests while the element is hidden */
  readonly clock: Clock;
  /** The element's sides for a layout of a graph with boxes or without, or the usual ones while it has none */
  readonly sides: (hasBoxes: boolean) => Seen["view"];
  /** `content`: the drawing is as high as a graph with boxes needs. Answers whether what is drawn is to be drawn anew */
  readonly setHeight: (height: unknown) => boolean;
}

interface Hears {
  ready(stage: Stage): void;
  failed(): void;
  /** Without a node it is beside them */
  press(node: GraphNode | undefined): void;
  /** What tells the application that a menu is asked for there, if it listens to that */
  menu(under: Under): Tell;
  /** Whether a line is dashed, dotted or shared in part by now: the drawing begins with what these need */
  parts(): boolean;
  /** Whether nothing is to glide, by now */
  still(): boolean;
  /** The browser has taken the drawing away, or given it back */
  lost(now: boolean): void;
  /** A layout of the application's own has answered for a graph that is seen */
  answered(): void;
  /**
   * There is something to look at by now: the size of the view is at rest, or such a layout has answered. `isOther`: than
   * what was drawn until then
   */
  seen(isOther: boolean): void;
}

// The names as the drawing writes them, and the size of the view
const seenIn =
  (
    drawing: () => Drawing,
    size: ReturnType<typeof sizing>,
    { requests }: Pick<Positions, "requests">,
  ) =>
  ({ nodes }: GraphData, isGrown: boolean): Seen => {
    const now = drawing();
    const pen = now.ruler();
    const view = isGrown ? size.grown() : size.anew();
    const letters = lettersOf(nodes.length, view, pen.font);
    const { width, height: line } = pen;
    const { boxes } = requests.room;
    const isSeen = (id: string) => now.isSeen(id);
    return { width, line, view, letters, boxes, isSeen };
  };

type Presses = Omit<DrawingEvents, "onLost" | "onRestored" | "isStill">;

// What a press is when it is let go
function clicking(
  pointer: Pointer,
  press: MenuPress,
): Pick<Presses, "onLift" | "onClick" | "onDouble"> {
  const isClick = (event: MouseEvent | TouchEvent) =>
    !press.isOther && !pointer.hasMoved(pointOf(event));
  return {
    onLift(event, keep) {
      press.end();
      if (!isClick(event)) keep();
    },
    onClick(event) {
      if (!isClick(event)) return;
      press.taken();
      pointer.click(event);
    },
    onDouble(event, keep) {
      if (!isClick(event)) return keep();
      press.taken();
      pointer.double(event, keep);
    },
  };
}

// Clicks, drags and what asks for a menu: a press is one of them
function pressing(
  pointer: Pointer,
  hears: Pick<Hears, "press" | "menu">,
  press: MenuPress,
  drags: Pick<Presses, "onDragStart" | "onDrag">,
): Presses {
  const menu = (): Tell => pointer.pressed && hears.menu(pointer.pressed);
  // Of the last event, by which the library drags: that of a pen's finger, which the pointer takes for the pen's own again
  let isBeside = false;
  // Two fingers move and zoom the view, also where the first came down on a dot
  let areTwo = false;
  return {
    onPress(under, event, waits) {
      areTwo = false;
      isBeside = under.isBeside === true;
      pointer.press(pointOf(event), under);
      // Asked for again as it opens: what was pressed may have gone by then
      press.down(event, menu() && ((at) => menu()?.(at)));
      // Beside a dot it may yet move the view, which is no press of the dot
      const mayMove = waits || (isBeside && under.node !== undefined);
      press.tell(() => hears.press(pointer.pressed?.node), mayMove);
    },
    onAgain: () => pointer.again(),
    onFingers(event, keep, stay) {
      areTwo = event.touches.length > 1;
      if (areTwo || pointer.hasMoved(pointOf(event))) press.end();
      if (press.isStill) keep();
      if (press.isMenu) stay();
    },
    onPointer(keep) {
      if (press.isOther) keep();
    },
    ...clicking(pointer, press),
    onCancel: () => press.cancel(),
    onMenu(there, event) {
      // Some browsers ask when the button is let go, which may be elsewhere
      const isElsewhere = pointer.hasMoved(pointOf(event));
      press.menu(event, isElsewhere ? hears.menu(there) : menu());
    },
    onDragStart(node, at, cancel) {
      // A finger that came down beside a dot moves the view
      const isNone = press.isOther || isBeside || areTwo;
      drags.onDragStart(isNone ? undefined : node, at, cancel);
    },
    onDrag(...what) {
      if (!press.isStill) drags.onDrag(...what);
    },
  };
}

const withoutPress = (hears: Hears): Omit<DrawingEvents, keyof Presses> => ({
  onLost: () => hears.lost(true),
  onRestored: () => hears.lost(false),
  isStill: () => hears.still(),
});

const sidesIn =
  (element: HTMLElement, { laidFor }: ReturnType<typeof heightOf>) =>
  (hasBoxes: boolean) => {
    const { clientWidth: width, clientHeight } = element;
    const height = laidFor(hasBoxes) ?? clientHeight;
    return sidesOf({ view: { width, height } });
  };

// Whether the height comes from the content: the layouts are then told one that does not
function heightOf(element: HTMLElement) {
  let isContent = false;
  return {
    laidFor: (hasBoxes: boolean) =>
      isContent && hasBoxes && hasOwnHeight(element) ? LAID_FOR : undefined,
    set(this: void, height: unknown): boolean {
      const before = isContent;
      isContent = height === "content";
      return before !== isContent;
    },
    isContent: () => isContent,
  };
}

// A size has come to rest
const rested =
  (element: HTMLElement, positions: Positions, hears: Hears) =>
  ({ isLayout, isDrawing }: Rested): void => {
    // The application's own layout knows of no size, and is not asked again for one
    if (isLayout && positions.active) positions.outdate();
    hears.seen(isLayout || isDrawing);
    // With a box the application's layout is told of another width
    if (positions.requests.isOtherWidth(element.clientWidth)) hears.answered();
  };

// The sizes of the element, and who may set its height
function sizesOf(element: HTMLElement, positions: Positions, hears: Hears) {
  const height = heightOf(element);
  const size = sizing(element, rested(element, positions, hears), () =>
    height.laidFor(positions.requests.hasBoxes),
  );
  // The next picture is laid out anew
  const settingFor =
    (drawing: Drawing): Stage["setHeight"] =>
    (asked) => {
      if (!height.set(asked)) return false;
      drawing.takeContent?.(height.isContent());
      // Without a box the height is none of the content's, nor where it is a share of the place around the graph
      if (!positions.requests.hasBoxes || !hasOwnHeight(element)) return false;
      positions.outdate();
      return positions.layout > 0;
    };
  return { size, settingFor, sides: sidesIn(element, height) };
}

/** Loads the drawing library and draws into the element; returns what ends both */
export function start(
  element: HTMLElement,
  pointer: Pointer,
  hears: Hears,
): () => void {
  let ended = false;
  let own: Drawing | undefined;
  let leaveSize: (() => void) | undefined;
  const press = new MenuPress();
  Promise.all([import("./sigma-parts.js"), import("./library.js")])
    .then(([sigma, { createDrawing, Positions }]) => {
      if (ended) return;
      const positions = new Positions(() =>
        positions.awaited === "anew" ? hears.seen(true) : hears.answered(),
      );
      // Before the drawing, which so has the new places when it fits them into the size
      const { size, settingFor, sides } = sizesOf(element, positions, hears);
      leaveSize = size.end;
      positions.seen = seenIn(() => own!, size, positions);
      own = createDrawing(
        element,
        {
          ...pressing(
            pointer,
            hears,
            press,
            dragging(positions, (id, place) => own?.put(id, place)),
          ),
          ...withoutPress(hears),
          // Boxes are measured in the letters
          onLetters: () => positions.requests.hasBoxes && hears.answered(),
        },
        hears.parts(),
        sigma,
      );
      const drew = () => size.drew() && positions.awaited !== "anew";
      const clock = framesOf(element);
      const setHeight = settingFor(own);
      hears.ready({ drawing: own, positions, drew, clock, sides, setHeight });
    })
    .catch((error: unknown) => {
      if (ended) return;
      hears.failed();
      if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
    });
  return () => {
    ended = true;
    press.end();
    leaveSize?.();
    own?.destroy();
  };
}

/** What a layout of the application's own reads of its state does not have the graph laid out again */
export const untracked = (layout: GraphLayout | LayoutFunction) =>
  typeof layout === "function"
    ? (...asks: Parameters<LayoutFunction>) => untrack(() => layout(...asks))
    : typeof layout === "string"
      ? layout
      : "auto";

const LISTS = ["hierarchyTypes", "center"];
const OPTIONS = [...LISTS, "direction"];
// A text is read as the one that is in it, and an empty one as nothing chosen
const isList = (value: unknown) =>
  Array.isArray(value) || (typeof value === "string" && value !== "");
// What one of a list is known by. A type may be an object, which counts by its text, or null; an id is neither
const keyIn = (name: string, one: unknown) =>
  name === "center" && typeof one === "object"
    ? undefined
    : typeKeyOf(one, textIn);
const valueOf = (name: string, value: unknown) =>
  LISTS.includes(name) && isList(value)
    ? [value].flat().filter((one) => keyIn(name, one) !== undefined)
    : value;
const isGiven = ([name, value]: readonly [string, unknown]) => {
  if (value === undefined) return true;
  if (name === "direction") return typeof value === "string";
  return value !== null && (!LISTS.includes(name) || isList(value));
};

// The ids and types in it as the layouts know them
const withKeys = ([name, value]: readonly [string, unknown]) =>
  [
    name,
    Array.isArray(value) ? value.map((one) => keyIn(name, one)) : value,
  ] as const;

/**
 * The options but for what is null, or no list where there is to be one, as from a stored setting. A layout of the
 * application's own finds its object as it is where all can be used
 */
export function optionsOf(
  given: LayoutOptions | null | undefined,
): LayoutOptions {
  if (!given) return {};
  const keys = new Set(quiet(() => Object.keys(given)));
  // Those that the layouts read by name: in a class they are accessors, which are no keys of its object
  const known = OPTIONS.filter((name) => quiet(() => name in given));
  // One that cannot be read is not given
  const all = [...new Set([...known, ...keys])].map(
    (name): readonly [string, unknown] =>
      quiet(
        () =>
          [name, valueOf(name, given[name as keyof LayoutOptions])] as const,
      ) ?? [name, null],
  );
  const usable = all.filter(isGiven);
  const options: LayoutOptions = Object.fromEntries(usable.map(withKeys));
  // What a class holds besides is in its object alone
  const isChanged = all.some((one) => keys.has(one[0]) && !isGiven(one));
  return ownedBy(options, isChanged ? Object.fromEntries(usable) : given);
}
