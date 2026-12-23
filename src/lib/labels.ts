// The labels of the drawing, on a canvas of the package's own: the drawing library writes each character by itself, which
// is wrong in many scripts, and lets labels lie over each other.
import { middleOf, tipOf } from "./edge-line.js";
import type { DrawnGraph } from "./graph.ts";
import { Pen } from "./label-pen.js";
import { WIDEST } from "./label-text.js";
import type { Place } from "./layout/place.ts";
import { lettersOf, radiusIn } from "./legible.js";
import type { Movement, Parts as Chooses } from "./names/choice.ts";
import { Chooser } from "./names/chooser.js";
import type { Text } from "./names/spots.ts";
import { writer } from "./names/write.js";
import type { EdgeState, NodeState } from "./state-fields.js";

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

interface Parts extends Omit<Chooses, "sigma" | "letters"> {
  /** Has the font and the colours */
  readonly element: HTMLElement;
  readonly sigma: Seen;
  /** Has the graph drawn again, after which `draw` is to be called */
  readonly redraw: () => void;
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

// Where the middle of an edge is on the screen
function middleIn(sigma: Seen, key: string, share: number): Place {
  const graph = sigma.getGraph();
  const [from, to] = graph
    .extremities(key)
    .map((node) => sigma.graphToViewport(graph.getNodeAttributes(node)));
  if (graph.isSelfLoop(key)) {
    const { loopRadius = 0 } = graph.getEdgeAttributes(key);
    const radius = radiusIn(sigma, graph.source(key), share);
    return tipOf(from, (loopRadius / 2) * radius);
  }
  return middleOf(from, to, graph.getEdgeAttributes(key));
}

// The label of the hovered edge, over its middle: all of them would cover the graph
function writeEdge(sigma: Seen, pen: Pen, share: number): void {
  const graph = sigma.getGraph();
  const key = graph.findEdge((edge) => sigma.getEdgeState(edge).isHovered);
  const label = key && graph.getEdgeAttribute(key, "label");
  if (!label) return;
  const { x, y } = middleIn(sigma, key, share);
  pen.write(label, { x: x - pen.width(label) / 2, y }, true);
}

// Is as large as a text in the element's font
function sampleIn(element: HTMLElement): HTMLElement {
  const sample = document.createElement("span");
  sample.className = "skg-font";
  sample.setAttribute("aria-hidden", "true");
  sample.textContent = "Mgi";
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
function namesIn(parts: Parts, pen: Pen) {
  const { sigma, share } = parts;
  const text = () => textIn(pen, sigma.getDimensions());
  const letters = () =>
    lettersOf(sigma.getGraph().order, sigma.getDimensions(), pen.font);
  const choice = new Chooser({ ...parts, letters }, text);
  const writeNodes = writer(sigma, pen, {
    ...{ text, share },
    letters: () => choice.letters,
    placed: () => choice.placed,
  });
  return { choice, writeNodes };
}

/** Writes the labels of what the drawing library has drawn on a canvas over it */
export function labels(canvas: HTMLCanvasElement, parts: Parts) {
  const { element, sigma, share, redraw } = parts;
  hide(canvas);
  const pen = new Pen(canvas, element);
  const { choice, writeNodes } = namesIn(parts, pen);
  const sample = sampleIn(element);
  let current: string | undefined;
  const loaded = () => {
    pen.forget();
    choice.forget();
    redraw();
  };
  const leaveFonts = hearFonts(loaded);
  const parted = inParts(choice, redraw);
  return {
    /** Its size changes with the element's font: `redraw` then */
    sample,
    /** To be called after each time the graph is drawn */
    draw(): void {
      if (pen.begin(sigma.getDimensions())) choice.stale();
      const zoom = zoomOf(sigma);
      parted.refresh(zoom);
      writeNodes((spot) => choice.shows(spot, zoom), current);
      writeEdge(sigma, pen, share());
    },
    /** Where those end that show, once the whole graph is seen at this zoom */
    ends: (whole: number, isAgain?: boolean) => choice.ends(whole, isAgain),
    clear: () => pen.clear(),
    /** Until what it answers with is called the graph may be drawn otherwise, without another choice of labels after it */
    keep: () => choice.keep(),
    /** What is drawn while it takes a picture has all of the labels */
    forPicture: parted.forPicture,
    /** A node stands elsewhere */
    changed: () => choice.stale(),
    /** Other styles: `isOther` if a label or the size of a node is another one */
    restyled(isOther: boolean): void {
      if (isOther) choice.stale();
    },
    /** Another graph, whose nodes begin to move or are where they belong */
    moved(movement: Movement): void {
      // Those of the graph before
      pen.forget();
      choice.moved(movement);
    },
    /** They have moved; at the end the labels are chosen anew */
    arrive(arrived: boolean): void {
      if (arrived) choice.moved({ arrived });
    },
    /** The node the keyboard is on, by its key */
    current(key?: string): void {
      current = key;
      redraw();
    },
    destroy(): void {
      leaveFonts();
      parted.stop();
      sample.remove();
    },
  };
}
