// How far up or down each column of the radial layout is moved for a graph that has grown to stay where it was.
import type { Side, Slot } from "./columns.ts";
import type { Place, Places } from "./place.ts";
import type { Before } from "./radial.ts";
import type { Sizes } from "./radial-size.ts";

// At most so far: of half the columns' height, and in rows
const MOST_OFF = 0.35;
const MOST_ROWS = 5;

/** By side, in units of the layout */
export type Offs = Readonly<Record<Side, number>>;

/** Of the nodes that stood there the one with the most new children: what the user has opened */
function openedOf(slots: readonly Slot[], before: Places): Slot | undefined {
  const added = ({ kin }: Slot) =>
    kin.children.filter(({ id }) => !before.has(id)).length;
  let best: Slot | undefined;
  let most = 0;
  for (const slot of slots.filter(({ kin }) => before.has(kin.id))) {
    const count = added(slot);
    if (count > most) [best, most] = [slot, count];
  }
  return best;
}

/** The one in the middle by size, or 0 */
export const middleOf = (values: number[]): number =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** So that the node that was opened stays, and at the other side most of the nodes. `placeOf`: where a slot would be */
export function offsOf(
  slots: readonly Slot[],
  placeOf: (slot: Slot) => Place,
  { up, down, row }: Pick<Sizes, "up" | "down" | "row">,
  before: Places | undefined,
): Offs {
  if (!before) return { "1": 0, "-1": 0 };
  const opened = openedOf(slots, before);
  const most = (MOST_OFF * (up + down)) / 2 + MOST_ROWS * row;
  const offAt = (side: Side) => {
    const own =
      opened?.side === side
        ? [opened]
        : slots.filter((slot) => slot.side === side);
    const offs = own.flatMap((slot) => {
      const stood = before.get(slot.kin.id);
      return stood ? stood.y - placeOf(slot).y : [];
    });
    return Math.max(-most, Math.min(most, middleOf(offs)));
  };
  return { "1": offAt(1), "-1": offAt(-1) };
}

/**
 * What those nodes keep that stand in the columns already, as a row above the middle goes there too. A single column says
 * nothing of sides, nor does the place of a node in that row
 */
export const withoutRow = (
  { places, sizes }: Before,
  row: { readonly has: (id: string) => boolean },
): Before | undefined =>
  sizes?.isOne
    ? undefined
    : { places: new Map([...places].filter(([id]) => !row.has(id))) };
