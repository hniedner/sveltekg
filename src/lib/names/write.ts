// Writes the names of the nodes that are in view.
import type { DrawnGraph, DrawnNode } from "../graph.ts";
import type { Pen, Under } from "../label-pen.ts";
import type { LabelWay } from "../label-way.ts";
import type { Place } from "../layout/place.ts";
import { ofNode, type NodeState } from "../state-fields.js";
import type { Sides } from "./choice.ts";
import type { Kept } from "./graph.ts";
import type { Standing } from "./named.ts";
import { radiusIn } from "../legible.js";
import {
  blockOf,
  blocksOf,
  isCut,
  offOf,
  spotAt,
  wholeOf,
  type Spot,
  type Text,
} from "./spots.js";

interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): Sides;
  graphToViewport(place: Place): Place;
  getNodeState(key: string): NodeState;
}

interface Written extends Place {
  readonly spot: Spot;
  /** Of the size of its letters */
  readonly letters: number;
  readonly under: Under;
}

const size = ofNode("size");
// Between a name that is singled out and what else is there; pills reach further than their names
const FREE = 4;
const PILLS = 8;

// The states of a node whose name shows in any case, from the lowest to the highest, which is written last; -1 for none
const rankOf = (
  { isHovered, spotlit, selected }: NodeState,
  isCurrent: boolean,
): number => [selected, spotlit, isCurrent, isHovered].lastIndexOf(true);

// Of these a name that is cut at rest is written whole
const isRead = ({ isHovered, selected }: NodeState, isCurrent: boolean) =>
  isHovered || selected || isCurrent;

type Shows = (spot: Standing) => boolean;
type Stand = Pick<Spot, "side" | "lines">;
// As a name is written now: closer it may be there in full
const shownOf = ({ spot }: Kept, shows: Shows): Standing | undefined =>
  [spot, spot.short].find((one) => one && shows(one));

// The same of one that is singled out: all of it may be there closer up
function restOf(
  kept: Kept | undefined,
  isWhole: boolean,
  shows: Shows,
): Stand | undefined {
  const now = kept && shownOf(kept, shows);
  return now && isWhole ? kept.spot : now;
}

const isNear = (at: number, reach: number, long: number) =>
  at + reach > 0 && at - reach < long;
const isIn = ({ x, y }: Place, { width, height }: Sides, w = 0, h = 0) =>
  isNear(x, w / 2, width) && isNear(y, h / 2, height);

const isOnPill = ({ under }: Written) => under.endsWith("pill");

const lieOver = (a: Written, b: Written): boolean =>
  Math.abs(a.x - b.x) <
    (a.letters * a.spot.w + b.letters * b.spot.w) / 2 +
      (isOnPill(a) ? PILLS : FREE) &&
  Math.abs(a.y - b.y) < (a.letters * a.spot.h + b.letters * b.spot.h) / 2;

// The nearest place at which all of it is in view, where it has room there
const inside = (at: number, long: number, view: number): number => {
  const half = FREE + long / 2;
  return 2 * half > view ? at : Math.min(view - half, Math.max(half, at));
};

// `share`: of its size, that the node is drawn at
function placeOf(
  sigma: Seen,
  node: DrawnNode,
  spot: Spot,
  share: number,
  letters = 1,
): Place {
  const { x, y } = sigma.graphToViewport(node);
  const { dx, dy } = offOf(spot, share / letters);
  return { x: x + letters * dx, y: y - letters * dy };
}

// Of a node that has just come and is on its way
const NOWHERE = { side: "right", lines: [] } as const;

// As at rest, or all of a name that is cut there
function blockAt(
  label: string,
  text: Text,
  lines: readonly string[],
  isWhole: boolean,
) {
  if (isWhole && isCut(label, lines)) return wholeOf(label, text);
  return lines.length > 0 ? blockOf(lines, text) : blocksOf(label, text)[0];
}

/** What is asked for each time the names are written */
interface Now {
  readonly way: () => LabelWay;
  readonly text: () => Text;
  /** Of their size, that nodes are drawn at, and that letters have */
  readonly share: () => number;
  readonly letters: () => number;
  readonly placed: () => ReadonlyMap<string, Kept>;
  /** Where a name has free ground in this view, all of it, whatever other names there are */
  readonly freeFor: (key: string) => readonly Spot[];
}

/** Writes the names of the nodes: those last that are singled out, to which others give way */
export class Writer {
  readonly #sigma: Seen;
  readonly #pen: Pen;
  readonly #now: Now;

  constructor(sigma: Seen, pen: Pen, now: Now) {
    this.#sigma = sigma;
    this.#pen = pen;
    this.#now = now;
  }

  write(shows: Shows, current: string | undefined): void {
    const first = this.#singled(shows, current);
    const over = [...first.values()];
    if (this.#now.way() !== "off")
      this.#now.placed().forEach((kept, key) => {
        const now = first.has(key) ? undefined : shownOf(kept, shows);
        const it = now && this.#resting(key, now);
        if (it && !over.some((other) => lieOver(it, other))) this.#put(it);
      });
    over.forEach((it) => this.#put(it));
  }

  #put(it: Written): void {
    const { spot, under, letters } = it;
    if (isIn(it, this.#sigma.getDimensions(), spot.w, spot.h))
      this.#pen.block(spot, it, under, letters);
  }

  // What is at rest: a node may be hidden since the names were chosen
  #resting(key: string, spot: Standing): Written | undefined {
    const graph = this.#sigma.getGraph();
    if (!graph.hasNode(key) || this.#sigma.getNodeState(key).muted)
      return undefined;
    const { share, way } = this.#now;
    const letters = this.#now.letters();
    const node = graph.getNodeAttributes(key);
    const at = placeOf(this.#sigma, node, spot, share(), letters);
    const plain = spot.ground ? "plate" : "nothing";
    return { ...at, spot, letters, under: way() === "pills" ? "pill" : plain };
  }

  #singled(shows: Shows, current?: string): Map<string, Written> {
    const ranks = this.#sigma
      .getGraph()
      .mapNodes((key, { label }) => ({
        key,
        label,
        rank: rankOf(this.#sigma.getNodeState(key), key === current),
      }))
      .filter(({ rank, label }) => rank >= 0 && label.trim() !== "")
      .sort((a, b) => a.rank - b.rank);
    return new Map(
      ranks.map(({ key }) => [key, this.#single(key, key === current, shows)]),
    );
  }

  // On a ground, and in view as long as its node is
  #single(key: string, isCurrent: boolean, shows: Shows): Written {
    const [sigma, state] = [this.#sigma, this.#sigma.getNodeState(key)];
    const node = sigma.getGraph().getNodeAttributes(key);
    const isWhole = isRead(state, isCurrent);
    const { side, lines } = this.#standOf(key, isWhole, shows);
    const block = blockAt(node.label, this.#now.text(), lines, isWhole);
    const now = spotAt(side, block, size(node, state));
    const at = placeOf(sigma, node, now, this.#ownShare(key));
    const view = sigma.getDimensions();
    const isSeen = isIn(sigma.graphToViewport(node), view);
    const strong = isWhole ? "strong pill" : "pill";
    return {
      x: isSeen ? inside(at.x, now.w, view.width) : at.x,
      y: isSeen ? inside(at.y, now.h, view.height) : at.y,
      ...{ spot: now, letters: 1 },
      under: this.#now.way() === "pills" ? strong : "plate",
    };
  }

  // Of its size, that a node is drawn at which is singled out
  #ownShare(key: string): number {
    const sigma = this.#sigma;
    const node = sigma.getGraph().getNodeAttributes(key);
    const own = size(node, sigma.getNodeState(key));
    return radiusIn(sigma, key, this.#now.share()) / own;
  }

  // Where it shows at rest, or else rather on free ground than where it would stand closer up
  #standOf(key: string, isWhole: boolean, shows: Shows): Stand {
    const kept = this.#now.placed().get(key);
    const closer = kept?.spot ?? NOWHERE;
    return restOf(kept, isWhole, shows) ?? this.#freeOf(key) ?? closer;
  }

  #freeOf(key: string): Spot | undefined {
    const node = this.#sigma.getGraph().getNodeAttributes(key);
    const share = this.#ownShare(key);
    const { width, height } = this.#sigma.getDimensions();
    return this.#now.freeFor(key).find((spot) => {
      const { x, y } = placeOf(this.#sigma, node, spot, share);
      return inside(x, spot.w, width) === x && inside(y, spot.h, height) === y;
    });
  }
}
