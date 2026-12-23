// The labels of the drawing, on a canvas of the package's own: the drawing library writes each character by itself, which
// is wrong in many scripts, and lets labels lie over each other.
import { middleOf, tipOf, type Line } from "./edge-line.js";
import type { DrawnGraph, DrawnNode } from "./graph.ts";
import { GAP, ladderOf, meets, zoomsOf } from "./label-choice.js";
import { Pen } from "./label-pen.js";
import { WIDEST } from "./label-text.js";
import type { Place } from "./layout/place.ts";
import { FURTHEST, radiusIn } from "./legible.js";
import type { End } from "./room.ts";
import { ofNode, type EdgeState, type NodeState } from "./state-fields.js";

// The labels are chosen anew where the whole graph is drawn so many times larger or smaller, as in another window
const OTHER = 1.25;
// A step of the ladder may be the zoom itself, but for the last digits
const NEARLY = 1 + 1e-6;

/** What of the drawing library it needs */
interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): { width: number; height: number };
  getCamera(): { readonly ratio: number };
  graphToViewport(place: Place): Place;
  getNodeState(key: string): NodeState;
  /** `parallelCount`: how many edges are between the same nodes */
  getEdgeState(key: string): EdgeState & { readonly parallelCount?: number };
  getEdgeDisplayData(key: string): Line | undefined;
}

interface Parts {
  /** Has the font and the colours */
  readonly element: HTMLElement;
  readonly sigma: Seen;
  /** The camera's ratio at the closest view */
  readonly closest: () => number;
  /** The share of their size that nodes are drawn at, now or at another ratio of the camera */
  readonly share: (ratio?: number) => number;
  /** Where the whole graph is seen all nodes have room for their size, but for what its labels take beside it */
  readonly hasRoom: () => boolean;
  /** Has the graph drawn again, after which `draw` is to be called */
  readonly redraw: () => void;
}

export interface Movement {
  readonly arrived: boolean;
  /** To places nobody knows yet, unlike in a glide */
  readonly settling?: boolean;
}

const size = ofNode("size");

// The states of a node whose label shows in any case, from the lowest to the highest, which is drawn last
const NONE = -1;
const rankOf = (
  { isHovered, spotlit, selected }: NodeState,
  isCurrent: boolean,
): number => [selected, spotlit, isCurrent, isHovered].lastIndexOf(true);
const isWhole = (
  { isHovered, selected }: NodeState,
  isCurrent: boolean,
): boolean => isHovered || isCurrent || selected;

// Pixels to one unit of the graph
function zoomOf(sigma: Seen): number {
  const [from, to] = [0, 1].map((x) => sigma.graphToViewport({ x, y: 0 }));
  return Math.hypot(to.x - from.x, to.y - from.y);
}

// Which labels show, as they were chosen last
interface Choice {
  /** From which zoom that of each node shows, by its key */
  readonly from: ReadonlyMap<string, number>;
  /** The zoom at which the graph was whole then */
  readonly whole: number;
  /** How close the view could come then */
  readonly nearest: number;
  /** From which zoom labels were to lie over no node */
  readonly clear: number;
}

const isNear = (a: number, b: number) => Math.abs(a - b) <= b / 1000;

type Chooses = Pick<Parts, "sigma" | "closest" | "share" | "hasRoom">;

// In a crowd seen from afar the nodes are dots: labels over them are better than none
const clearFrom = ({ share, hasRoom }: Chooses, whole: number): number =>
  hasRoom() ? 0 : whole / share(1);

function choose(parts: Chooses, pen: Pen, whole: number): Choice {
  const { sigma, closest } = parts;
  const nearest = closest();
  const clear = clearFrom(parts, whole);
  const graph = sigma.getGraph();
  const nodes = graph.mapNodes((key, { x, y, label, size }) => ({
    x,
    y,
    label: pen.short(label),
    size,
    edges: graph.degree(key),
  }));
  const ladder = ladderOf(whole / FURTHEST, whole / nearest);
  const { width, height } = pen;
  const zooms = zoomsOf(nodes, ladder, { width, height }, meets, clear);
  const from = new Map(
    graph.mapNodes((key) => key).map((key, i) => [key, zooms[i]]),
  );
  return { from, whole, nearest, clear };
}

function chooser(parts: Chooses, pen: Pen) {
  const { sigma, closest } = parts;
  let choice: Choice = { from: new Map(), whole: 0, nearest: 0, clear: 0 };
  let isStale = true;
  let movement: Movement = { arrived: true };
  const isOther = (now: number) => {
    const { whole, nearest, clear } = choice;
    const isLike = now <= whole * OTHER && whole <= now * OTHER;
    return (
      !isLike || closest() < nearest || !isNear(clearFrom(parts, now), clear)
    );
  };
  return {
    /** Answers with what brings back those that are chosen now */
    keep() {
      const before = [choice, isStale] as const;
      return () => {
        [choice, isStale] = before;
      };
    },
    stale() {
      isStale = true;
    },
    moved(now: Movement) {
      movement = now;
      isStale = true;
      if (now.settling) choice = { ...choice, from: new Map() };
    },
    /** Those chosen before go along while the nodes move */
    refresh(zoom: number): void {
      const now = zoom * sigma.getCamera().ratio;
      // It is 0 where a side is as long as the margins around the graph: no label has room, and to find that out takes long
      if (now <= 0 || !movement.arrived || !(isStale || isOther(now))) return;
      choice = choose(parts, pen, now);
      isStale = false;
    },
    /** Those that would be chosen; none while the nodes are on their way */
    at(whole: number): Choice["from"] {
      pen.takeFont();
      // Those that are drawn are to be the same
      isStale = true;
      return movement.arrived ? choose(parts, pen, whole).from : new Map();
    },
    shows: (key: string, zoom: number) =>
      (choice.from.get(key) ?? Infinity) <= zoom * NEARLY,
  };
}

// Whether a label that begins there is in view, at least in part
const isSeen = (
  { x, y }: Place,
  { width, height }: { width: number; height: number },
  line: number,
): boolean => x > -WIDEST && x < width && y > -line && y < height + line;

// The labels of nodes: first those that have room, then those of nodes that are singled out
function nodeWriter(sigma: Seen, pen: Pen) {
  const at = (node: DrawnNode, state: NodeState) => {
    const { x, y } = sigma.graphToViewport(node);
    return { x: x + size(node, state) + GAP, y };
  };
  return (shows: (key: string) => boolean, current: string | undefined) => {
    const view = sigma.getDimensions();
    const singled: { rank: number; write: () => void }[] = [];
    const single = (node: DrawnNode, state: NodeState, isCurrent: boolean) => {
      const text = isWhole(state, isCurrent)
        ? node.label
        : pen.short(node.label);
      singled.push({
        rank: rankOf(state, isCurrent),
        write: () => pen.write(text, at(node, state), true),
      });
    };
    const plain = (node: DrawnNode, state: NodeState) => {
      const place = at(node, state);
      if (isSeen(place, view, pen.height))
        pen.write(pen.short(node.label), place, false);
    };
    sigma.getGraph().forEachNode((key, node) => {
      if (node.label === "") return;
      const state = sigma.getNodeState(key);
      if (rankOf(state, key === current) !== NONE)
        single(node, state, key === current);
      else if (!state.muted && shows(key)) plain(node, state);
    });
    singled.sort((a, b) => a.rank - b.rank).forEach(({ write }) => write());
  };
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
  const { parallelCount = 1 } = sigma.getEdgeState(key);
  const line = sigma.getEdgeDisplayData(key) ?? {};
  return middleOf(from, to, line, parallelCount > 1);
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

// Where the labels of a choice end
const endsOf = (sigma: Seen, pen: Pen, from: Choice["from"]): End[] =>
  [...from].map(([key, zoom]) => {
    const { x, label, size } = sigma.getGraph().getNodeAttributes(key);
    const reach = size + GAP + pen.width(pen.short(label));
    return { x, reach, from: zoom / NEARLY };
  });

/** Writes the labels of what the drawing library has drawn on a canvas over it */
export function labels(canvas: HTMLCanvasElement, parts: Parts) {
  const { element, sigma, share, redraw } = parts;
  canvas.classList.add("skg-labels");
  // The graph as text has them, and the drawing a name
  canvas.setAttribute("aria-hidden", "true");
  const pen = new Pen(canvas, element);
  const choice = chooser(parts, pen);
  const writeNodes = nodeWriter(sigma, pen);
  const sample = sampleIn(element);
  let current: string | undefined;
  const loaded = () => {
    pen.forget();
    choice.stale();
    redraw();
  };
  document.fonts.addEventListener("loadingdone", loaded);
  return {
    /** Its size changes with the element's font: `redraw` then */
    sample,
    /** To be called after each time the graph is drawn */
    draw(): void {
      if (pen.begin(sigma.getDimensions())) choice.stale();
      const zoom = zoomOf(sigma);
      choice.refresh(zoom);
      writeNodes((key) => choice.shows(key, zoom), current);
      writeEdge(sigma, pen, share());
    },
    /** Where those end that show, once the whole graph is seen at this zoom */
    ends: (whole: number) => endsOf(sigma, pen, choice.at(whole)),
    clear: () => pen.clear(),
    /** Until what it answers with is called the graph may be drawn otherwise, without another choice of labels after it */
    keep: () => choice.keep(),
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
      document.fonts.removeEventListener("loadingdone", loaded);
      sample.remove();
    },
  };
}
