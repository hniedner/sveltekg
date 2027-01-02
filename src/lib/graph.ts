import { MultiDirectedGraph } from "graphology";
import type { DrawnBox } from "./box/drawn.ts";
import { repeats, type GraphData } from "./data.js";
import { reachOf } from "./edge-line.js";
import {
  AGAIN,
  FULL,
  keepLines,
  lookOf,
  spreadEdges,
  statesIn,
  type Sight,
} from "./edge-look.js";
import { sideOf, type Sided } from "./ground.js";
import { seenIn, written } from "./label-text.js";
import type { Run, RunOf } from "./layout/drawn.ts";
import type { Line } from "./layout/line.ts";
import type { Place, Places } from "./layout/place.ts";
import type { StateStyles, Styles } from "./style.ts";
import { textOfType } from "./type-labels.js";
import type { GraphEdge, GraphNode, LineKind, NodeStyle } from "./types.ts";
import type { Rgb } from "./colours.ts";
import { shareLines, type Shared } from "./shared-lines.js";
import { placeStrokes, type StruckAt } from "./struck-place.js";

/** What the drawing reads from a node. `node` is the package's record of it; `own` gives the application's object. */
export interface DrawnNode extends Sided<NodeStyle> {
  readonly node: GraphNode;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly states: StateStyles["node"];
  /** Of any node in a graph that is drawn to scale, as with a box: it is no larger for being singled out */
  readonly isScaled?: boolean | undefined;
  /** Of a node that is a box, whose `size` is half of its longer side */
  readonly box?: DrawnBox | undefined;
  readonly boxRatio?: number | undefined;
  readonly boxCorner?: number | undefined;
  /** Its `textColor` */
  readonly ink?: string | undefined;
  /** Of a box without a fill, the colour of its text: what the overview map has of it */
  readonly mapColor?: string | undefined;
}

/** Straight along an axis but between two shares of the way */
export interface Ranks extends Extract<Line, { readonly along: unknown }> {
  /** How far beside the edges with the same ends, as a share of its length while its nodes are where they are */
  readonly aside: number;
  /** The same in units of the layout, wherever they go */
  readonly apart: number;
  /** In place of `aside` where it may lean (facing.ts): along its axis and across it, as shares of the length of its way */
  readonly beside?:
    { readonly along: number; readonly over: number } | undefined;
  /** Beside one that faces its nodes: `apart` is to the left of its own way, as it is for that */
  readonly isTurning?: boolean;
}

/** What the drawing reads from an edge */
export interface DrawnEdge {
  readonly edge: GraphEdge;
  readonly label: string;
  readonly color: string;
  readonly width: number;
  /** Its width where nodes have their size; `width` may be more, where all is drawn smaller */
  readonly full: number;
  /** Whether it has gaps */
  readonly line: LineKind;
  /** Whether strokes are drawn across it, as across those of its kind (struck.ts) */
  readonly mark?: "struck" | undefined;
  /** Where on it they stand, as long as it has any (struck-place.ts) */
  readonly struckAt?: StruckAt | undefined;
  readonly path: "line" | "curved" | "ranks" | "round";
  readonly curvature?: number | undefined;
  /** Of an edge along the ranks of a layout (path-one.ts) */
  readonly ranks?: Ranks | undefined;
  /** What of it is in common with others that look different (shared-lines.ts) */
  readonly shared?: Shared | undefined;
  /** By what it is told from such; and how a plain one is seen there, among boxes */
  readonly look: string;
  readonly plain?: Rgb | undefined;
  /** It faces its nodes along this axis, wherever they stand (facing.ts) */
  readonly facing?: "x" | "y" | undefined;
  /** Of an edge that goes round others: how far to the left, in its heights (path-one.ts) */
  readonly round?: number | undefined;
  /** How much further out it goes than the first one with the same ends, in units of the layout */
  readonly further?: number | undefined;
  /** How much of it is in the box at its end, where that is nearly half or more (edge-line.ts) */
  readonly covered?: number | undefined;
  /** What the layout says of it */
  readonly run: Run;
  /** Of a loop, in radii of its node. The drawing library takes it for the diameter */
  readonly loopRadius?: number;
  readonly states: StateStyles["edge"];
}

export type DrawnGraph = MultiDirectedGraph<DrawnNode, DrawnEdge>;

// What the styles may change of a node and of an edge, and the words for the types
const nodeLook = (
  node: GraphNode,
  index: number,
  styles: Styles,
  sight: Sight,
) => {
  const look = {
    ...sideOf(styles.nodes[index], sight.ground),
    label: written(node.label),
    states: statesIn(styles, sight).node,
  };
  // Also where it is no box, for one that is one no longer
  const isScaled = styles.sized !== undefined;
  const box = styles.sized?.dress(node, look, sight);
  return { ...look, isScaled, box: undefined, ...box };
};
const labelOf = ({ label, type }: GraphEdge, { edgeLabels }: Styles) =>
  written(seenIn(label) ? label : textOfType(edgeLabels, type));

/**
 * The keys of the drawn nodes: numbers, not ids. graphology and sigma look keys up in plain objects, where an id such
 * as "__proto__" would reach the built-in ones. A node keeps its key through changes of the data, by which sigma knows
 * what is hovered or dragged.
 */
export class Keys {
  readonly #byId = new Map<string, string>();

  of(id: string): string {
    const key = this.#byId.get(id) ?? String(this.#byId.size);
    this.#byId.set(id, key);
    return key;
  }
}

/** The key of a node, if there is one to look for */
export const keyOf = (keys: Keys, id: string | undefined) =>
  id === undefined ? undefined : keys.of(id);

// Gives the loops of each node their size, the first in the data the least. They have no way between two sides
const LOOP = { path: "line", ranks: undefined, facing: undefined } as const;
function sizeLoops(graph: DrawnGraph): void {
  const before = new Map<string, number>();
  graph.forEachEdge((key, edge, source, target, { size }) => {
    const { width, facing } = edge;
    if (source !== target) return;
    const index = before.get(source) ?? 0;
    before.set(source, index + 1);
    const loopRadius = 2 * reachOf(size, width, index);
    graph.mergeEdgeAttributes(key, { loopRadius, ...(facing && LOOP) });
  });
}

/** How the edges are drawn, by the layout and by what they are on */
export interface Lines {
  readonly runOf: RunOf;
  readonly sight: Sight;
}

const PLAIN: Lines = { runOf: () => ({}), sight: FULL };

// Where boxes stand in one column the lines of one run down beside them together, the longest first: so each is seen up
// to where it turns in
const roundOf = ({ run: { isMain, line } }: Pick<DrawnEdge, "run">) =>
  isMain && line && "round" in line ? line.round : 0;

// Those that are lighter first, under the others
const under = (a: Pick<DrawnEdge, "run">, b: Pick<DrawnEdge, "run">) =>
  Number(a.run.isMain ?? false) - Number(b.run.isMain ?? false) ||
  roundOf(a) - roundOf(b);

function addEdges(
  graph: DrawnGraph,
  edges: readonly GraphEdge[],
  styles: Styles,
  { runOf, sight }: Lines,
  keys: Keys,
): void {
  const isRepeated = repeats();
  edges
    .map((edge, index) => ({ edge, index, run: runOf(edge) }))
    .filter(({ edge }) => !isRepeated(edge))
    .sort(under)
    .forEach(({ edge, index, run }) =>
      graph.addEdgeWithKey(
        String(index),
        keys.of(edge.source),
        keys.of(edge.target),
        {
          edge,
          label: labelOf(edge, styles),
          ...lookOf(index, run, styles, sight),
        },
      ),
    );
  sizeLoops(graph);
  spreadEdges(graph);
  placeStrokes(graph);
  shareLines(graph);
}

/**
 * The data as the graph the drawing reads. The key of an edge is its place in the data; the same edge several times is
 * drawn once
 */
export function toGraph(
  { nodes, edges }: GraphData,
  styles: Styles,
  places: Places,
  keys = new Keys(),
  lines = PLAIN,
): DrawnGraph {
  const graph: DrawnGraph = new MultiDirectedGraph();
  nodes.forEach((node, index) =>
    graph.addNode(keys.of(node.id), {
      ...nodeLook(node, index, styles, lines.sight),
      ...places.get(node.id)!,
      node,
    }),
  );
  addEdges(graph, edges, styles, lines, keys);
  return graph;
}

/** Puts a node elsewhere; one that is hidden meanwhile is not in the graph */
export function putNodes(graph: DrawnGraph, places: Places): void {
  graph.updateEachNodeAttributes(
    (_, drawn) => ({ ...drawn, ...places.get(drawn.node.id) }),
    // By which sigma does no more than it must
    { attributes: ["x", "y"] },
  );
  keepLines(graph);
  placeStrokes(graph);
  shareLines(graph);
}

export function putNode(graph: DrawnGraph, key: string, place: Place): void {
  if (!graph.hasNode(key)) return;
  graph.mergeNodeAttributes(key, place);
  keepLines(graph);
  placeStrokes(graph);
  shareLines(graph);
}

type Look = ReturnType<typeof nodeLook>;

// By what its name is chosen a place for
const isOtherLook = (look: Look, drawn: DrawnNode): boolean =>
  look.label !== drawn.label ||
  look.size !== drawn.size ||
  look.box?.said !== drawn.box?.said;

/**
 * Gives the nodes and edges of a graph other styles, or other lines, where they are, and the labels they have now.
 * Answers whether a label, the size of a node or the head of an arrow is another one
 */
export function restyle(
  graph: DrawnGraph,
  styles: Styles,
  sight: Sight = FULL,
  runOf: (edge: GraphEdge, run: Run) => Run = (_, run) => run,
): boolean {
  // The graph holds its nodes in the order of the data
  let index = 0;
  let isOther = false;
  graph.updateEachNodeAttributes((_, drawn) => {
    const look = nodeLook(drawn.node, index++, styles, sight);
    isOther ||= isOtherLook(look, drawn);
    return { ...drawn, ...look };
  });
  graph.updateEachEdgeAttributes((key, drawn) => {
    const run = runOf(drawn.edge, drawn.run);
    const look = lookOf(Number(key), run, styles, sight);
    isOther ||= look.full !== drawn.full || look.mark !== drawn.mark;
    return { ...drawn, label: labelOf(drawn.edge, styles), ...look };
  }, AGAIN);
  sizeLoops(graph);
  spreadEdges(graph);
  placeStrokes(graph);
  shareLines(graph);
  return isOther;
}
