// What `Positions` keeps from one change of the data to the next.
import { edgeKeys, type GraphData } from "../data.js";
import { listKeys } from "../type-labels.js";
import type { GraphLayout, GraphNode, LayoutOptions } from "../types.ts";
import { resolve } from "./auto.js";
import { bent } from "./bends.js";
import { runsOf, type RunOf } from "./drawn.js";
import type { SeenForce } from "./force-seen.ts";
import { PLAIN, type Frame } from "./frame.js";
import {
  around,
  between,
  fromOrigin,
  originOf,
  startsOf,
  type Looked,
} from "./growth.js";
import { arrange, type Arranged, type LayoutName } from "./layout.js";
import { lacking, loaded, type Part } from "./loaded.js";
import { placeNew, usualGap } from "./place-new.js";
import type { Place, Places } from "./place.ts";
import type { Before } from "./radial.ts";
import type { Boxes, Seen } from "./seen.ts";
import { asked, middle, RANKED, readsTypes, sameShape } from "./wanted.js";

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
const formOf = ({ drawn = { places: new Map() } }: State) => {
  const { sizes } = drawn;
  if (sizes) return `columns ${sizes.isOne} ${sizes.isLowered === true}`;
  return isColumn(drawn) ? "column" : "plain";
};

/**
 * Whether one column took the place of ranks, or columns that of rings, or the other way, or two columns became one,
 * or what stood above the middle went into them: that is another picture
 */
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

// Those that were there before in the order they had then, each of the others in the place it has now
function inOrderOf<Of>(
  before: readonly Of[],
  now: readonly Of[],
  keyOf: (one: Of) => string,
): readonly Of[] {
  // An edge may be there several times
  const keysOf = listKeys();
  const last = new Map(
    keysOf(before.map(keyOf)).map((key, index) => [key, index]),
  );
  const at = keysOf(now.map(keyOf)).map((key) => last.get(key));
  const stood = [...now.keys()].filter((index) => at[index] !== undefined);
  const sorted = [...stood].sort((a, b) => at[a]! - at[b]!);
  if (sorted.every((index, i) => index === stood[i])) return now;
  const all = [...now];
  stood.forEach((index, i) => (all[index] = now[sorted[i]]));
  return all;
}

const nodeKey = ({ id }: GraphNode) => id;

function inOrder(before: GraphData, now: GraphData): GraphData {
  const nodes = inOrderOf(before.nodes, now.nodes, nodeKey);
  const keyOf = edgeKeys();
  const edges = inOrderOf(before.edges, now.edges, (edge) =>
    keyOf(edge, edge.type),
  );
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

/** A ranked layout of a graph that has grown, which keeps what it can of `last`, the state with the data of now */
export function rankedAgain(
  last: State,
  active: LayoutName,
  options: LayoutOptions,
  seen: Seen,
  dragged: Places,
): Arranged {
  const { data, center } = last;
  const direction = directionOf(last, options);
  const all = { ...options, center, direction };
  return arrange(data, active, all, seen, beforeOf(last, dragged));
}

/** A force layout from scratch, which has yet to settle */
export const runAnew = (data: GraphData, seen: Seen): SeenForce =>
  new (loaded("force").SeenForce)(data, seen);

/** Forgets where the nodes were dragged that are gone */
export function dropGone(
  dragged: Map<string, Place>,
  { nodes }: GraphData,
): void {
  const ids = new Set(nodes.map(({ id }) => id));
  for (const id of dragged.keys()) if (!ids.has(id)) dragged.delete(id);
}

/** Settles a force layout that has grown, from these places */
function runAgain(
  { positions: stood, frame = PLAIN }: State,
  data: GraphData,
  places: Places,
  seen: Seen,
  dragged: Places,
): SeenForce {
  const isNew = (id: string) => !stood.has(id);
  const grown = { places, frame, isNew };
  const run = new (loaded("force").SeenForce)(data, seen, grown);
  dragged.forEach((place, id) => run.hold(id, place));
  return run;
}

/** Once the nodes of a force layout stand their edges run round them */
export function ended(
  state: State | undefined,
  { frame }: SeenForce,
  isAgain: boolean,
): State | undefined {
  if (!state) return undefined;
  const { data, positions, gap } = state;
  return {
    ...{ ...state, frame },
    ...saidOf(data, { places: positions, lines: bent(data, positions) }),
    // Measured anew after each change, the gap would shrink with every step
    gap: isAgain ? gap : usualGap(positions),
  };
}

// Only a graph with boxes stays at what was seen of it
function lookedAt(
  stood: Looked["stood"] = new Map(),
  { boxes, parents }: Arranged,
  isSeen: Seen["isSeen"],
): Looked | undefined {
  return boxes && parents && isSeen ? { parents, stood, isSeen } : undefined;
}

/**
 * The way from where the nodes of `last` are to where they are drawn, around the node that was changed since `before`, or
 * of a graph with boxes around what of it was seen
 */
export function glideOf(
  last: State,
  before: GraphData,
  drawn: Arranged,
  dragged: Places,
  { isSeen }: Pick<Seen, "isSeen"> = {},
): { readonly glide: Glide; readonly state: State } {
  const { data, positions, center } = last;
  const { places } = drawn;
  const looked = lookedAt(last.drawn?.parents, drawn, isSeen);
  const stood = { data: before, positions };
  const to = around(places, stood, data, dragged, center, looked);
  return {
    glide: { from: startsOf(data, positions, to), to },
    state: {
      ...{ ...last, ...saidOf(data, drawn) },
      positions: new Map(to),
      origin: originOf(places, to, dragged),
    },
  };
}

/**
 * Whether the picture of `last` stays for these data under what is wanted. One node that is left is no arrangement to
 * keep: a concept that is expanded for the first time, or a step to its neighbour, is another graph. `isComputed`: there
 * are no places yet to keep
 */
export function stays(
  last: State,
  data: GraphData,
  wanted: string,
  isComputed: boolean,
): boolean {
  if (last.wanted !== wanted) return false;
  if (isComputed) return sameShape(last.data, data, readsTypes(last.active!));
  const kept = data.nodes.filter(({ id }) => last.positions.has(id)).length;
  // The same single node, or none. One that is left of several is laid out anew, or it may be out of view
  const isAll = kept === data.nodes.length && last.positions.size <= 1;
  return kept > 1 || isAll;
}

/** The same for a layout by its name, where that of `last` is in force */
export function keeps(
  last: State,
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
  isComputed: boolean,
): boolean {
  const { active } = last;
  if (!active) return false;
  return stays(last, data, asked(name, active, options), isComputed);
}

/** Whether the picture of `last` is one of the same graph, with room for its boxes where it has ranks, which go by them */
export const isFor = (
  { active, drawn, data }: State,
  now: GraphData,
  boxes: Pick<Boxes, "key"> | undefined,
) =>
  sameShape(data, now, readsTypes(active!)) &&
  (active !== "hierarchy" || drawn?.boxes === boxes?.key);

/** What is to be loaded before these can be drawn after `last`: a picture that stays keeps its layout, which is there */
export function needed(
  last: State | undefined,
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
  isComputed: boolean,
): Part | undefined {
  if (last && keeps(last, data, name, options, isComputed)) return undefined;
  return lacking(resolve(data, name, options));
}

/** `before` as it stands for these data, where a layout that was to take its place is not to be had */
export const restored = (
  before: State,
  data: GraphData,
  wanted: string,
): State => ({
  ...before,
  data,
  wanted,
  positions: new Map(placeNew(data, before.positions, before.gap)),
});

/** A layout from scratch: the state it leaves, but for what `Positions` knows of it, and what has yet to settle */
export function laidOut(
  data: GraphData,
  name: GraphLayout,
  options: LayoutOptions,
  seen: Seen,
) {
  const active = resolve(data, name, options);
  const run = active === "force" ? runAnew(data, seen) : undefined;
  const drawn = run ? undefined : arrange(data, active, options, seen);
  return {
    active,
    run,
    wanted: asked(name, active, options),
    positions: new Map(run?.places() ?? drawn!.places),
    said: {
      center: middle(active, data, options.center),
      ...saidOf(data, drawn),
    },
  };
}

/** What stood before the application's own layout was asked for another picture */
export class Aside {
  #state: State | undefined;
  /** There is nothing to show: no layout has placed the nodes, and none is to */
  isBare = false;

  /** Not what stands for an answer that nobody has seen */
  keep(state: State | undefined, awaited: "anew" | "change" | undefined): void {
    if (awaited !== "anew") this.#state = state ?? this.#state;
  }

  /** The picture there was, for these data, where no other one is to be had */
  back(data: GraphData, wanted: string): State | undefined {
    const before = this.#state;
    this.isBare = !before;
    return before && restored(before, data, wanted);
  }
}

/** Puts the nodes that glide so far on their way, from 0 to 1 */
export function glided(
  positions: Map<string, Place> | undefined,
  glide: Glide | undefined,
  share: number,
): void {
  glide?.to.forEach((place, id) =>
    positions?.set(id, between(glide.from.get(id)!, place, share)),
  );
}

/** A grown graph whose nodes stay, with the new ones near their neighbours; a force layout goes on to settle them */
export function movedOn(
  last: State,
  next: State,
  seen: Seen,
  dragged: Places,
): { readonly state: State; readonly run?: SeenForce } {
  const { data } = next;
  const positions = new Map(placeNew(data, last.positions, last.gap));
  const state = { ...next, positions };
  if (state.active !== "force") return { state };
  return { state, run: runAgain(last, data, positions, seen, dragged) };
}
