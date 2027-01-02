import { edgeKeys, type GraphData } from "../data.js";
import { written } from "../label-text.js";
import type { LayoutOptions } from "../types.ts";
import { columnsOf, type Columns, type Slot } from "./columns.js";
import { crownOf, descentTo, type Crown, type Lead } from "./crown.js";
import type { Drawn, NameRoom } from "./drawn.ts";
import { crowned } from "./crown-rows.js";
import { familyOf, parentsOf, ranksBy, type Family } from "./kin.js";
import { inRows, neighbours, type Place, type Places } from "./place.js";
import { WIDEST } from "./polish.js";
import {
  foldedLines,
  foldedNames,
  foldedPlaces,
  foldedSizes,
  isUnderButtons,
} from "./radial-fold.js";
import { curveTo, linesOf, namesOf } from "./radial-lines.js";
import { drawRings } from "./radial-rings.js";
import {
  asideOf,
  BESIDE,
  fits,
  isLong,
  LEAST_NAME,
  sizesOf,
  type Sizes,
} from "./radial-size.js";
import { offsOf } from "./radial-steady.js";
import { centre } from "./rings.js";
import { UNSEEN, type Seen } from "./seen.js";

/** What was drawn of a graph that has grown or shrunk since */
export interface Before {
  /** From the middle */
  readonly places: Places;
  /** Of its columns, if it stood in such */
  readonly sizes?: Sizes | undefined;
}

// Of more nodes the surroundings of the middle are lost between two columns: they stand on rings
const MANY = 100;
// A graph that grows keeps its columns up to so many, and one that shrinks its rings down to so many
const [GROWN, SHRUNK] = [120, 80];
// Between two nodes in the middle, and two that nothing leads to
const PAIR = 120;
const LOOSE = 80;
// A node has its size where the next is 2.5 of its diameters away (legible.ts). In a row it may have two thirds of the height
const GRANTED = 1.6;
// Then it is less wide than this part of the distance that is granted for
const WIDEST_DOT = 0.9;
// In a single column names pass over and under the nodes of the next rows, too
const LITTLE = 1.2;
const MIDDLE: NameRoom = { side: "below", lines: 2, width: WIDEST };

/** What the picture is drawn of */
interface Scene {
  readonly data: GraphData;
  readonly center: readonly string[];
  readonly options: LayoutOptions;
  readonly seen: Seen;
  readonly before: Before | undefined;
}

function widthsOf({ data: { nodes }, seen }: Scene) {
  const labels = new Map(nodes.map(({ id, label }) => [id, written(label)]));
  const full = (id: string) => seen.width(labels.get(id)!);
  return { full, cut: (id: string) => Math.min(WIDEST, full(id)) };
}

// The edges that rank, one of several that are the same
function leadsOf({ data, options }: Scene): Lead[] {
  const keyOf = edgeKeys();
  const ranking = data.edges.filter(ranksBy(options));
  const leads = new Map(
    ranking.map((edge) => [keyOf(edge), [edge.source, edge.target] as Lead]),
  );
  return [...leads.values()];
}

// What nothing leads to, in rows below all others
function addRest(places: Map<string, Place>, { rest }: Family): void {
  let [left, low] = [0, 0];
  places.forEach(({ x, y }) => {
    left = Math.min(left, x);
    low = Math.min(low, y);
  });
  inRows(rest.length, { x: left, y: low - LOOSE }, LOOSE).forEach((place, i) =>
    places.set(rest[i], place),
  );
}

// At each side the highest line from the middle, and from its end up to the highest node there: what stands above the
// middle is to be between them
const bordersOf = ({ slots }: Columns, places: Places): Place[][] =>
  ([1, -1] as const).flatMap((own) => {
    const all = slots
      .filter(({ side }) => side === own)
      .map(({ kin, step }) => ({ step, ...places.get(kin.id)! }));
    const highest = (some: typeof all) =>
      some.reduce((top, each) => (each.y > top.y ? each : top));
    if (all.length === 0) return [];
    const first = all.filter(({ step }) => step === 1);
    // Where rows are close some stand further in than others
    const x = own * Math.min(...first.map((place) => Math.abs(place.x)));
    const { y } = highest(first);
    return [[...curveTo({ x, y }), { x, y: highest(all).y }]];
  });

// How far apart the nodes of a column are
const apartIn = ({ row, dots }: Sizes) => Math.max(row, dots * row * 0.5);

// How wide a name may be, by the id of its node, in pixels
const widthIn =
  (places: Places, { end, scale }: Sizes) =>
  (id: string): number => {
    const { x } = places.get(id)!;
    const free = end[x < 0 ? -1 : 1] - Math.abs(x);
    return Math.max(LEAST_NAME, free / scale - BESIDE);
  };

/** The columns and what stands above the middle, before anything has its place */
interface Plan {
  readonly family: Family;
  readonly crown: Crown;
  readonly columns: Columns;
  readonly sizes: Sizes;
  /** What the middle leads to had a place above it, and is too much for that by now */
  readonly isTurned: boolean;
}

/** The nodes in the middle with what stands beside it, and what stands above */
type Around = Pick<Plan, "family" | "crown"> & Pick<Family, "middle">;

// `isUp`: whether any stand above the middle, where that is known
function aroundOf(
  scene: Scene,
  isOne: boolean,
  isUp: boolean | undefined,
): Around {
  const { data, center, options } = scene;
  const family = familyOf(data, center, options, isUp, isOne);
  const crown = crownOf(family.above, leadsOf(scene), widthsOf(scene).cut);
  const middle = family.middle.map((kin) => {
    const children = kin.children.filter(({ id }) => !crown.has(id));
    return { ...kin, children };
  });
  return { family, crown, middle };
}

function kinOf(
  scene: Scene,
  isOne: boolean,
  last: Sizes | undefined,
): Around & Pick<Plan, "isTurned"> {
  // What stands above the middle does so again in a graph that has grown, however crowded it is there
  const wasUp = last?.isUp || undefined;
  const around = aroundOf(scene, isOne, wasUp);
  const { family, crown } = around;
  // Without the types every edge ranks, so nothing tells parents from other neighbours: a long row of them is no rank
  const isTooLong =
    !scene.options.hierarchyTypes &&
    isLong(family, crown, isOne, scene.seen, last);
  return isTooLong
    ? { ...aroundOf(scene, isOne, false), isTurned: wasUp === true }
    : { ...around, isTurned: false };
}

// As it was `last`, or else in two columns if a view has room for these
function planOf(scene: Scene, last: Sizes | undefined): Plan {
  const { center, seen, before } = scene;
  const { full } = widthsOf(scene);
  const inOne = (
    columns: Columns,
    { family, crown, middle }: Around,
  ): Sizes => {
    const names = [
      ...descentTo(center, family.above, leadsOf(scene), crown).rows,
      ...center.map((id) => ({ id, step: 0 })),
      ...columns.slots.map(({ kin: { id }, step }) => ({ id, step })),
    ];
    const isLow = isUnderButtons(names, full, seen);
    const rows = columns.rows + middle.length - 1;
    return foldedSizes(rows, crown.size, isLow, seen);
  };
  const as = (isOne: boolean): Plan => {
    const kin = kinOf(scene, isOne, last);
    const { family, crown, middle, isTurned } = kin;
    const columns = columnsOf(middle, isOne, before?.places);
    const sizes = isOne
      ? inOne(columns, kin)
      : sizesOf(columns, crown, full, seen);
    return { family, crown, columns, sizes, isTurned };
  };
  if (last) {
    const { first, step, end, isOne } = last;
    const plan = as(isOne);
    return { ...plan, sizes: { ...plan.sizes, first, step, end } };
  }
  const wide = as(false);
  return fits(wide.columns, wide.sizes, full, seen) ? wide : as(true);
}

// Beside the middle in two columns
function placesBeside(
  { family: { middle }, columns, sizes, crown }: Plan,
  scene: Scene,
): Map<string, Place> {
  const before = scene.before?.places;
  const aside = ((middle.length - 1) * PAIR) / 2;
  const { first, step, up, row } = sizes;
  const placeOf = (slot: Slot): Place => ({
    x:
      slot.side *
      (aside + first + (slot.step - 1) * step - asideOf(slot.row, sizes)),
    y: up - row * (slot.row + 0.5),
  });
  const offs = offsOf(columns.slots, placeOf, sizes, before);
  const places = new Map([
    ...middle.map(({ id }, i) => [id, { x: i * PAIR - aside, y: 0 }] as const),
    ...columns.slots.map((slot) => {
      const { x, y } = placeOf(slot);
      return [slot.kin.id, { x, y: y + offs[slot.side] }] as const;
    }),
  ]);
  const room = {
    ...{ rank: sizes.rank, gap: WIDEST_DOT * apartIn(sizes) },
    ...{ borders: bordersOf(columns, places), before },
    // Beyond that there is room for no name
    wide: Math.min(...Object.values(sizes.end)) - LEAST_NAME * sizes.scale,
  };
  crowned(crown, room).forEach((place, id) => places.set(id, place));
  return places;
}

function drawWide(scene: Scene, plan: Plan): Drawn {
  const { family, columns, sizes } = plan;
  const places = placesBeside(plan, scene);
  addRest(places, family);
  const parents = parentsOf(family);
  const beside = new Map(columns.slots.map((slot) => [slot.kin.id, slot]));
  return {
    ...{ places, parents, sizes, apart: GRANTED * apartIn(sizes) },
    lines: linesOf(scene.data, places, parents, beside, sizes),
    names: new Map([
      ...scene.center.map((id) => [id, MIDDLE] as const),
      ...namesOf(beside, parents, widthIn(places, sizes)),
    ]),
  };
}

function drawFolded(
  scene: Scene,
  { family, crown, columns, sizes }: Plan,
): Drawn {
  const { data, seen, center } = scene;
  const above = descentTo(center, family.above, leadsOf(scene), crown);
  const places = foldedPlaces(above.rows, family.middle, columns, sizes);
  const ids = [...places.keys()];
  addRest(places, family);
  const parents = parentsOf(family);
  crown.forEach((_, id) => parents.delete(id));
  above.parents.forEach((over, id) => parents.set(id, over));
  const isHigh = sizes.row >= (2 * seen.line + 4) * sizes.scale;
  return {
    ...{ places, parents, sizes, apart: LITTLE * apartIn(sizes) },
    lines: foldedLines(data, places, parents, sizes),
    names: new Map(foldedNames(ids, parents, widthIn(places, sizes), isHigh)),
  };
}

function drawColumns(scene: Scene): Drawn {
  const plan = planOf(scene, scene.before?.sizes);
  // Nothing of a row is of use in columns: they are laid out as if there had been none
  if (plan.isTurned) return drawColumns({ ...scene, before: undefined });
  return plan.sizes.isOne ? drawFolded(scene, plan) : drawWide(scene, plan);
}

// What nothing leads to counts for nothing: it stands below all others
function isRound(
  data: GraphData,
  center: readonly string[],
  options: LayoutOptions,
  before: Before | undefined,
): boolean {
  const kept = before?.sizes ? GROWN : SHRUNK;
  const most = before ? kept : MANY;
  const { length } = data.nodes;
  return (
    length > most &&
    length - familyOf(data, center, options, false).rest.length > most
  );
}

// The other form starts anew
const keptAs = (isRings: boolean, before: Before | undefined) =>
  !before?.sizes === isRings ? before : undefined;

/**
 * Up to a hundred nodes: a column at each side of the middle, where every node has a row to itself, by their relation,
 * what ranks below the middle lowest; what it ranks under is above it. Where a view has no room for the names of two
 * columns they stand below the middle, one after the other. More nodes stand on rings round the middle. A graph that has
 * grown or shrunk a little keeps the picture it had `before`, with its order and widths
 */
export function drawRadial(
  data: GraphData,
  options: LayoutOptions,
  seen: Seen = UNSEEN,
  before?: Before,
): Drawn {
  const center = centre(data, options.center, neighbours(data));
  const isRings = isRound(data, center, options, before);
  const kept = keptAs(isRings, before);
  return isRings
    ? drawRings(data, center, options, kept?.places)
    : drawColumns({ data, center, options, seen, before: kept });
}
