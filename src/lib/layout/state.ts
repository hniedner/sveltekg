// What `Positions` keeps from one change of the data to the next.
import type { GraphData } from "../data.ts";
import type { GraphEdge, GraphNode, LayoutOptions } from "../types.ts";
import { bent } from "./bends.js";
import { runsOf, type RunOf } from "./drawn.js";
import { SeenForce } from "./force-seen.js";
import { PLAIN, type Frame } from "./frame.js";
import { around, fromOrigin, originOf, startsOf } from "./growth.js";
import type { Arranged, LayoutName } from "./layout.ts";
import { usualGap } from "./place-new.js";
import type { Place, Places } from "./place.ts";
import type { Before } from "./radial.ts";
import type { Seen } from "./seen.ts";
import { RANKED } from "./wanted.js";

export interface Arrangement {
  /** The same map as before when no node was placed or removed */
  readonly positions: Places;
  /** The graph was laid out anew and is to be shown whole */
  readonly fit: boolean;
}

export interface State {
  readonly data: GraphData;
  /** Undefined for the application's own */
  readonly active: LayoutName | undefined;
  readonly wanted: string;
  readonly positions: Map<string, Place>;
  /** For new nodes, from the last layout */
  readonly gap: number;
  /** The nodes in the middle of the radial layout, which a graph that grows keeps */
  readonly center: readonly string[];
  /** Where the layout's 0, 0 is by now */
  readonly origin?: Place;
  /** What the layout says besides the places */
  readonly drawn?: Arranged | undefined;
  /** And of the edges that were there then */
  readonly runOf?: RunOf | undefined;
  /** How the force layout was turned and stretched, which a graph that grows keeps */
  readonly frame?: Frame | undefined;
}

/** What a layout of these data says, if it has ended */
export const saidOf = (
  data: GraphData,
  drawn: Arranged | undefined,
): Pick<State, "drawn" | "runOf"> => ({
  drawn,
  runOf: drawn && runsOf(data, drawn),
});

/** Nodes that go to the places of another layout around the same node */
export interface Glide {
  /** Where they go. A node that is dragged meanwhile is not among them */
  readonly to: Map<string, Place>;
  readonly from: Places;
}

// In one column a name has no other side than the one it is given
const isColumn = ({ names }: Partial<Arranged>) =>
  [...(names?.values() ?? [])].some(({ only }) => only);

// The radial layout has sizes for columns, two of them or one, and none for rings
const formOf = ({ drawn }: State) =>
  drawn?.sizes ? "columns" : isColumn(drawn ?? {}) ? "column" : "plain";

/** Whether one column took the place of ranks, or columns that of rings, or the other way: that is another picture */
export const isOtherForm = (last: State, now: State) =>
  formOf(last) !== formOf(now);

/** What the next layout of a graph that has grown is told. Dragged nodes say nothing of where they belong */
export const beforeOf = (
  { positions, origin = { x: 0, y: 0 }, drawn }: State,
  dragged: Places,
): Before => ({
  places: fromOrigin(positions, origin, dragged),
  sizes: drawn?.sizes,
});

// An edge may be there several times
function numbered(keys: readonly string[]): string[] {
  const counts = new Map<string, number>();
  return keys.map((key) => {
    const count = counts.get(key) ?? 0;
    counts.set(key, count + 1);
    return `${count} ${key}`;
  });
}

// Those that were there before in the order they had then, each of the others in the place it has now
function inOrderOf<Of>(
  before: readonly Of[],
  now: readonly Of[],
  keyOf: (one: Of) => string,
): readonly Of[] {
  const last = new Map(
    numbered(before.map(keyOf)).map((key, index) => [key, index]),
  );
  const at = numbered(now.map(keyOf)).map((key) => last.get(key));
  const stood = [...now.keys()].filter((index) => at[index] !== undefined);
  const sorted = [...stood].sort((a, b) => at[a]! - at[b]!);
  if (sorted.every((index, i) => index === stood[i])) return now;
  const all = [...now];
  stood.forEach((index, i) => (all[index] = now[sorted[i]]));
  return all;
}

const nodeKey = ({ id }: GraphNode) => id;
const edgeKey = ({ source, target, type }: GraphEdge) =>
  JSON.stringify([source, target, type]);

function inOrder(before: GraphData, now: GraphData): GraphData {
  const nodes = inOrderOf(before.nodes, now.nodes, nodeKey);
  const edges = inOrderOf(before.edges, now.edges, edgeKey);
  // The same object is known at once for the same graph
  return nodes === now.nodes && edges === now.edges ? now : { nodes, edges };
}

// How data in the order of a picture were handed over: known at once when they come again, as with another style
const given = new WeakMap<GraphData, GraphData>();

/**
 * The data as they are laid out where the picture is to stay. The layouts with ranks take from the order of the data what
 * nothing else tells, as that of leaves, and a server that is asked anew may answer in another
 */
export function asBefore({ active, data }: State, now: GraphData): GraphData {
  if (given.get(data) === now) return data;
  if (data === now || !RANKED.has(active!)) return now;
  const next = inOrder(data, now);
  given.set(next, now);
  return next;
}

/** A hierarchy that has grown runs the same way as before, also where that was chosen for it */
export const directionOf = ({ drawn }: State, { direction }: LayoutOptions) =>
  drawn?.direction ?? direction;

/** Settles a force layout that has grown, from these places */
export function runAgain(
  { positions: stood, frame = PLAIN }: State,
  data: GraphData,
  places: Places,
  seen: Seen,
  dragged: Places,
): SeenForce {
  const isNew = (id: string) => !stood.has(id);
  const run = new SeenForce(data, seen, { places, frame, isNew });
  dragged.forEach((place, id) => run.hold(id, place));
  return run;
}

/** Once the nodes of a force layout stand their edges run round them */
export function ended(
  state: State,
  { frame }: SeenForce,
  isAgain: boolean,
): State {
  const { data, positions, gap } = state;
  return {
    ...{ ...state, frame },
    ...saidOf(data, { places: positions, lines: bent(data, positions) }),
    // Measured anew after each change, the gap would shrink with every step
    gap: isAgain ? gap : usualGap(positions),
  };
}

/** The way from where the nodes of `last` are to where they are drawn, around the node that was changed since `before` */
export function glideOf(
  last: State,
  before: GraphData,
  drawn: Arranged,
  dragged: Places,
): { readonly glide: Glide; readonly state: State } {
  const { data, positions, center } = last;
  const { places } = drawn;
  const to = around(places, { data: before, positions }, data, dragged, center);
  return {
    glide: { from: startsOf(data, positions, to), to },
    state: {
      ...{ ...last, ...saidOf(data, drawn) },
      positions: new Map(to),
      origin: originOf(places, to, dragged),
    },
  };
}
