// The labels of the drawing, on a canvas of the package's own: the drawing library writes each character by itself, which
// is wrong in many scripts, and lets labels lie over each other.
import { buttonsOver } from "./covers.js";
import { writeEdges } from "./edge-label.js";
import type { DrawnGraph } from "./graph.ts";
import { Pen, TOKENS, type Ruler } from "./label-pen.js";
import { WIDEST } from "./label-text.js";
import type { LabelWay } from "./label-way.ts";
import type { Place } from "./layout/place.ts";
import { lettersOf } from "./legible.js";
import type { Movement, Parts as Chooses } from "./names/choice.ts";
import { Chooser } from "./names/chooser.js";
import type { Text } from "./names/spots.ts";
import { Writer } from "./names/write.js";
import { ofNode, type EdgeState, type NodeState } from "./state-fields.js";

export type { Movement };

/** What of the drawing library it needs */
interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): { width: number; height: number };
  getCamera(): { readonly ratio: number };
  graphToViewport(place: Place): Place;
  getNodeState(key: string): NodeState;
  getEdgeState(key: string): EdgeState;
}

interface Parts extends Omit<Chooses, "sigma" | "letters" | "isPills"> {
  /** Has the font and the colours */
  readonly element: HTMLElement;
  readonly sigma: Seen;
  /** Has the graph drawn again, after which `draw` is to be called */
  readonly redraw: () => void;
  /** Hears that the letters are others from now on */
  readonly remeasure?: (() => void) | undefined;
}

// Of a line, in a narrow view: a name takes at most so much of its width, but always this many pixels
const SHARE = 0.32;
const LEAST = 110;

// In the font that the element has by now
function textIn(pen: Pen, { width }: { width: number }): Text {
  pen.takeFont();
  return {
    width: pen.width,
    height: pen.height,
    cut: pen.cut,
    most: Math.min(WIDEST, Math.max(LEAST, SHARE * width)),
  };
}

// Pixels to one unit of the graph
function zoomOf(sigma: Seen): number {
  const [from, to] = [0, 1].map((x) => sigma.graphToViewport({ x, y: 0 }));
  return Math.hypot(to.x - from.x, to.y - from.y);
}

// Of a sample, whose colours are the element's: for another one there is no event
const TOLD = ["color", "background-color", ...Object.values(TOKENS)]
  .map((name) => `${name} 1ms`)
  .join(", ");

// What is done where the letters are others, or may be
function letters(
  { sigma, redraw, remeasure }: Parts,
  pen: Pen,
  choice: Chooser,
) {
  return {
    /** A font has loaded */
    loaded: (): void => {
      pen.forget();
      choice.forget();
      redraw();
      remeasure?.();
    },
    /** Before each picture */
    begin: (): void => {
      if (!pen.begin(sigma.getDimensions())) return;
      choice.changed();
      remeasure?.();
    },
  };
}

const colorOf = ofNode("color");
const borderColorOf = ofNode("borderColor");
const borderWidthOf = ofNode("borderWidth");

// The text of the boxes, under all names
function writeBoxes(pen: Pen, sigma: Seen, share: number): void {
  pen.also((context, line) =>
    sigma.getGraph().forEachNode((key, node) => {
      if (!node.box) return;
      const state = sigma.getNodeState(key);
      node.box.write(context, line, {
        ...sigma.graphToViewport(node),
        ...{ share, ink: node.ink, muted: state.muted },
        fill: colorOf(node, state),
        border: {
          color: borderColorOf(node, state),
          width: borderWidthOf(node, state),
        },
      });
    }),
  );
}

// Is as large as a text in the element's font
function sampleIn(element: HTMLElement): HTMLElement {
  const sample = document.createElement("span");
  sample.className = "skg-font";
  sample.setAttribute("aria-hidden", "true");
  sample.textContent = "Mgi";
  // Before all rules of the page, as those that stop transitions while its scheme changes: this one is how the drawing hears
  // of other colours, which are then to be there at once
  sample.style.setProperty("transition", TOLD, "important");
  element.style.setProperty("transition", "none", "important");
  element.append(sample);
  return sample;
}

// Hears of each font that has loaded, until what it returns is called
function hearFonts(loaded: () => void): () => void {
  document.fonts.addEventListener("loadingdone", loaded);
  return () => document.fonts.removeEventListener("loadingdone", loaded);
}

// The graph as text has the names, and the drawing one of its own
function hide(canvas: HTMLCanvasElement): void {
  canvas.classList.add("skg-labels");
  canvas.setAttribute("aria-hidden", "true");
}

// Has the names chosen, in parts where that takes long: the page goes on between them, and those that are found show once
// all are. A picture has all of them
function inParts(choice: Chooser, redraw: () => void) {
  let later: ReturnType<typeof setTimeout> | undefined;
  let isPicture = false;
  const goOn = () => {
    clearTimeout(later);
    later = setTimeout(() => (choice.go() ? redraw() : goOn()));
  };
  return {
    refresh(this: void, zoom: number): void {
      if (!choice.refresh(zoom, isPicture)) goOn();
    },
    forPicture<Taken>(this: void, take: () => Taken): Taken {
      isPicture = true;
      try {
        return take();
      } finally {
        isPicture = false;
      }
    },
    stop: () => clearTimeout(later),
  };
}

// The names of the nodes: which are chosen, and what writes them
function namesIn(parts: Parts, pen: Pen, way: () => LabelWay) {
  const { sigma, share } = parts;
  const text = () => textIn(pen, sigma.getDimensions());
  const isPills = () => way() === "pills";
  const letters = () =>
    lettersOf(sigma.getGraph().order, sigma.getDimensions(), pen.font);
  const choice = new Chooser({ ...parts, letters, isPills }, text);
  const names = new Writer(sigma, pen, {
    ...{ text, share, way },
    letters: () => choice.letters,
    placed: () => choice.placed,
    freeFor: (key, label) => choice.freeFor(key, label),
  });
  return { choice, names };
}

// What the keys and the application single out, whose names are written in any case
function singledOut(redraw: () => void) {
  let current: string | undefined;
  let lines: readonly string[] = [];
  return {
    now: () => ({ current, lines }),
    offered: {
      /** The node the keyboard is on, by its key */
      current(key?: string): void {
        current = key;
        redraw();
      },
      /** The lines whose names are written beside that of a hovered one, by their keys, those first that matter most */
      lines(keys: readonly string[]): void {
        lines = keys;
        redraw();
      },
    },
  };
}

/** What the drawing offers of the names, and `more` beside it */
export const named = <More extends object>(
  written: ReturnType<typeof labels>,
  more: More,
) => ({
  ruler: () => written.ruler(),
  covered: () => written.covered(),
  setLabels: (way: LabelWay) => written.setLabels(way),
  ...more,
});

// What becomes of the graph while it is drawn
const changesOf = (choice: Chooser, pen: Pen, redraw: () => void) => ({
  /**
   * The view has another size, and stays so. `fit` has the graph seen in it as before, by the names that it has there. In a
   * view that the user has moved nothing is done for that, and so nothing else has the names chosen
   */
  rest(fit: () => void): void {
    choice.rest();
    fit();
    if (choice.isStale) redraw();
  },
  /** Other parts lie over the drawing */
  covered(): void {
    choice.changed();
    redraw();
  },
  /** By which another graph is laid out before it is drawn: it measures names as they are written then */
  ruler(): Ruler {
    pen.takeFont();
    pen.forget();
    return pen;
  },
  /** A node stands elsewhere */
  changed: () => choice.changed(),
  /** Other styles: `isOther` if a label, the size of a node or the head of an arrow is another one */
  restyled(isOther: boolean): void {
    if (isOther) choice.changed();
  },
  /** Another graph, whose nodes begin to move or are where they belong */
  moved(movement: Movement): void {
    pen.next();
    choice.moved(movement);
  },
  /** They have moved; at the end the labels are chosen anew */
  arrive(arrived: boolean): void {
    if (arrived) choice.moved({ arrived });
  },
});

/** Writes the labels of what the drawing library has drawn on a canvas over it */
export function labels(canvas: HTMLCanvasElement, parts: Parts) {
  const { element, sigma, share, redraw } = parts;
  hide(canvas);
  const sample = sampleIn(element);
  const pen = new Pen(canvas, element);
  let way: LabelWay = "plain";
  const { choice, names } = namesIn(parts, pen, () => way);
  const singled = singledOut(redraw);
  const { loaded, begin } = letters(parts, pen, choice);
  const leaveFonts = hearFonts(loaded);
  // The element has another colour by now: the page's scheme or a token has changed
  sample.addEventListener("transitionrun", redraw);
  const parted = inParts(choice, redraw);
  return {
    /** Its size changes with the element's font: `redraw` then. Of other colours it hears by itself */
    sample,
    /** To be called after each time the graph is drawn */
    draw(): void {
      begin();
      const zoom = zoomOf(sigma);
      parted.refresh(zoom);
      writeBoxes(pen, sigma, share());
      const { current, lines } = singled.now();
      const there = names.write((spot) => choice.shows(spot, zoom), current);
      writeEdges(sigma, pen, share(), lines, there);
    },
    /** Where those end that show, once the whole graph is seen at this zoom */
    ends: (whole: number, isAgain?: boolean) => choice.ends(whole, isAgain),
    /** The buttons over the drawing, once the nodes are at their places: until then the view would jump for them */
    buttons: () => (choice.areThere ? buttonsOver(element) : undefined),
    /** The same of these nodes alone, by their keys, at a zoom that the camera has at this ratio */
    reach: (keys: readonly string[], zoom: number, ratio: number) =>
      choice.reach(keys, zoom, ratio),
    clear: () => pen.clear(),
    /** Until what it answers with is called the graph may be drawn otherwise, without another choice of labels after it */
    keep: () => choice.keep(),
    /** What is drawn while it takes a picture has all of the labels */
    forPicture: parted.forPicture,
    ...changesOf(choice, pen, redraw),
    /** Names of nodes are written in another way from now on. The room for them stays, by which nothing moves */
    setLabels(now: LabelWay): void {
      if (now === way) return;
      way = now;
      choice.changed();
      redraw();
    },
    ...singled.offered,
    destroy(): void {
      leaveFonts();
      parted.stop();
      // The browser tells of a change from before, also once it is gone
      sample.removeEventListener("transitionrun", redraw);
      sample.remove();
    },
  };
}
