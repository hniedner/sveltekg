import { edgeKeys, type GraphData } from "../data.js";
import { written } from "../label-text.js";
import type { LayoutOptions } from "../types.ts";
import { columnsOf, type Columns, type Slot } from "./columns.js";
import { crownOf, descentTo, type Crown, type Lead } from "./crown.js";
import type { Drawn, NameRoom } from "./drawn.ts";
import { crowned, hasLength } from "./crown-rows.js";
import { familyOf, parentsOf, ranksBy, type Family, type Kin } from "./kin.js";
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
  isDenser,
  isHigh,
  LEAST_NAME,
  sizesOf,
  type Sizes,
} from "./radial-size.js";
import { offsOf, withoutRow } from "./radial-steady.js";
import { centre } from "./rings.js";
import { UNSEEN, viewOf, type Seen } from "./seen.js";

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
// In a single column so many that the middle leads to may stand above it where no types are named
const FEW = 8;
const MIDDLE: NameRoom = { side: "below", lines: 2, width: WIDEST };

/** What the picture is drawn of */
interface Scene {
  readonly data: GraphData;
  readonly center: readonly string[];
  readonly options: LayoutOptions;
  readonly seen: Seen;
  readonly before: Before | undefined;
  /** The graph has just outgrown the row above its middle, whose nodes go into the columns now */
  readonly isOutgrown?: boolean;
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

// In a single column, where the rows have the height for all names
function inOne(
  { center, seen }: Scene,
  columns: Columns,
  { family, crown, middle }: Around,
  leads: readonly Lead[],
  full: (id: string) => number,
): Sizes {
  const names = [
    ...descentTo(center, family.above, leads, crown).rows,
    ...center.map((id) => ({ id, step: 0 })),
    ...columns.slots.map(({ kin: { id }, step }) => ({ id, step })),
  ];
  const isLow = isUnderButtons(names, full, seen);
  const rows = columns.rows + middle.length - 1;
  return foldedSizes(rows, crown.size, isLow, seen);
}

// In one column or in two; `isUp` as above
function planAs(scene: Scene, isOne: boolean, isUp?: boolean): Plan {
  const { full } = widthsOf(scene);
  const around = aroundOf(scene, isOne, isUp);
  const { family, crown, middle } = around;
  const { before, isOutgrown } = scene;
  const columns = columnsOf(
    middle,
    isOne,
    before?.places,
    before && isOutgrown && !isOne,
  );
  const sizes = isOne
    ? inOne(scene, columns, around, leadsOf(scene), full)
    : sizesOf(columns, crown, full, scene.seen);
  return { family, crown, columns, sizes };
}

const isFit = ({ columns, sizes }: Plan, scene: Scene) =>
  fits(columns, sizes, widthsOf(scene).full, scene.seen);

// Whether the rows above the middle have no room for their names, or in a single column more than a few stand there
function isCramped(scene: Scene, plan: Plan): boolean {
  const { family, crown, sizes } = plan;
  if (sizes.isOne) {
    const isNear = ({ parent }: Kin) => scene.center.includes(parent!.id);
    return family.above.filter(isNear).length > FEW;
  }
  const { room } = besideOf(plan, scene);
  const half = (sizes.scale * viewOf(scene.seen).width) / 2 - BESIDE;
  return !hasLength(crown, { ...room, wide: Math.min(room.wide, half) });
}

// Without the types every edge ranks, so nothing tells parents from other neighbours: what has no room above the middle
// may as well stand beside it
const mayLower = ({ options }: Scene, { crown }: Plan) =>
  !options.hierarchyTypes && crown.size > 0;

const lowered = (plan: Plan): Plan => ({
  ...plan,
  sizes: { ...plan.sizes, isLowered: true },
});

// What stands above the middle gives way: it goes into two columns, or where there is room for one only a few stay above
function planGivingWay(scene: Scene): Plan {
  const flat = planAs(scene, false, false);
  if (isFit(flat, scene)) return lowered(flat);
  const one = planAs(scene, true);
  return isCramped(scene, one) ? lowered(planAs(scene, true, false)) : one;
}

// What has just outgrown its row goes into two columns at once: one would be but a step on the way
const hasRoom = (plan: Plan, scene: Scene) =>
  !isCramped(scene, plan) &&
  (!plan.sizes.isOne || (!scene.isOutgrown && isHigh(plan.sizes, scene.seen)));

// In two columns if the view has room for these, or else in one. What stands above the middle gives way where it has no
// room, unless all would be drawn smaller then
function planAnew(scene: Scene): Plan {
  const wide = planAs(scene, false);
  const plan = isFit(wide, scene) ? wide : planAs(scene, true);
  if (!mayLower(scene, wide) || hasRoom(plan, scene)) return plan;
  const next = planGivingWay(scene);
  return isDenser(next.sizes, plan.sizes, scene.seen) ? plan : next;
}

// As it was `last`. What stood above the middle does so again, however crowded it is there
function planAgain(scene: Scene, last: Sizes): Plan {
  const { first, step, end, isOne, isUp, isLowered } = last;
  const plan = planAs(scene, isOne, isLowered ? false : isUp || undefined);
  return { ...plan, sizes: { ...plan.sizes, first, step, end, isLowered } };
}

// The middle and the two columns beside it, and the room that they leave above it
function besideOf({ family: { middle }, columns, sizes }: Plan, scene: Scene) {
  const before = scene.before?.places;
  const aside = ((middle.length - 1) * PAIR) / 2;
  const { first, step, up, row } = sizes;
  const placeOf = (slot: Slot): Place => ({
    x:
      slot.side *
      (aside + first + (slot.step - 1) * step - asideOf(slot.row, sizes)),
    y: up - row * (slot.row + 0.5),
  });
  // What has outgrown its row is shown whole anew: there is no place to hold, and the columns stand about the middle
  const held = scene.isOutgrown ? undefined : before;
  const offs = offsOf(columns.slots, placeOf, sizes, held);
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
  return { places, room };
}

function drawWide(scene: Scene, plan: Plan): Drawn {
  const { family, columns, sizes } = plan;
  const { places, room } = besideOf(plan, scene);
  crowned(plan.crown, room).forEach((place, id) => places.set(id, place));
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
    lines: foldedLines(data, places, parents, sizes, seen),
    names: new Map(foldedNames(ids, parents, widthIn(places, sizes), isHigh)),
  };
}

// In as many columns, and with what stands above the middle there in both
const isAlike = ({ sizes }: Plan, { sizes: last }: Plan) =>
  sizes.isOne === last.isOne && !sizes.isLowered;

// The row above the middle has no room any more. Where it stays all the same, so does all else
function planOutgrown(scene: Scene, again: Plan): readonly [Scene, Plan] {
  const before = withoutRow(scene.before!, again.crown);
  const anew = { ...scene, before, isOutgrown: true };
  const next = planAnew(anew);
  return isAlike(next, again) ? [scene, again] : [anew, next];
}

function planOf(scene: Scene): readonly [Scene, Plan] {
  if (!scene.before?.sizes) return [scene, planAnew(scene)];
  const again = planAgain(scene, scene.before.sizes);
  return mayLower(scene, again) && isCramped(scene, again)
    ? planOutgrown(scene, again)
    : [scene, again];
}

function drawColumns(asked: Scene): Drawn {
  const [scene, plan] = planOf(asked);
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
