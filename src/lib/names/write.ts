// Writes the names of the nodes that are in view.
import type { DrawnBox } from "../box/drawn.ts";
import type { DrawnGraph, DrawnNode } from "../graph.ts";
import type { Pen, Under } from "../label-pen.ts";
import type { LabelWay } from "../label-way.ts";
import type { Place } from "../layout/place.ts";
import { ofNode, type NodeState } from "../state-fields.js";
import { shownOf, type Shows, type Sides } from "./choice.js";
import type { Kept } from "./graph.ts";
import type { Standing } from "./named.ts";
import type { Box } from "../beside-line.ts";
import { isIn, inside } from "../in-view.js";
import { kept as asRead, WIDEST } from "../label-text.js";
import { radiusIn } from "../legible.js";
import { Stands, type Stand } from "./stands.js";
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
  /** Of its node at rest */
  readonly color: string;
}

const size = ofNode("size");
// Between a name that is singled out and what else is there; pills reach further than their names
const FREE = 4;
const PILLS = 8;
// No name reaches further from its node, in pixels
const REACH = 1.5 * WIDEST;
// A word that is longer than all that is drawn of the name of a dot
const UNBROKEN = /[^\s/]{200}/;

// The states of a node whose name shows in any case, from the lowest to the highest, which is written last; -1 for none
const rankOf = (
  { pointed, spotlit, selected }: NodeState,
  isCurrent: boolean,
): number => [selected, spotlit, isCurrent, pointed].lastIndexOf(true);

// Of these a name that is cut at rest is written whole
const isRead = ({ pointed, selected }: NodeState, isCurrent: boolean) =>
  pointed || selected || isCurrent;

// The same of one that is singled out: all of it may be there closer up
function restOf(
  kept: Kept | undefined,
  isWhole: boolean,
  shows: Shows,
): Stand | undefined {
  const now = kept && shownOf(kept, shows);
  return now && isWhole ? kept.spot : now;
}

const isOnPill = ({ under }: Written) => under.endsWith("pill");

const lieOver = (a: Written, b: Written): boolean =>
  Math.abs(a.x - b.x) <
    (a.letters * a.spot.w + b.letters * b.spot.w) / 2 +
      (isOnPill(a) ? PILLS : FREE) &&
  Math.abs(a.y - b.y) < (a.letters * a.spot.h + b.letters * b.spot.h) / 2;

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

const closerUp = (kept: Kept | undefined): Stand => kept?.spot ?? NOWHERE;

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
  /** Where a label has free ground at a node in this view, all of it, whatever other names there are */
  readonly freeFor: (key: string, label: string) => readonly Stand[];
}

/** Writes the names of the nodes: those last that are singled out, to which others give way */
export class Writer {
  readonly #sigma: Seen;
  readonly #pen: Pen;
  readonly #now: Now;
  readonly #stands = new Stands();
  #boxes: Box[] = [];

  constructor(sigma: Seen, pen: Pen, now: Now) {
    this.#sigma = sigma;
    this.#pen = pen;
    this.#now = now;
  }

  /** Answers with where they stand */
  write(shows: Shows, current: string | undefined): readonly Box[] {
    this.#boxes = [];
    const first = this.#singled(shows, current);
    const over = [...first.values()];
    if (this.#now.way() !== "off")
      this.#now.placed().forEach((kept, key) => {
        const now = first.has(key) ? undefined : shownOf(kept, shows);
        const it = now && this.#resting(key, now);
        if (it && !over.some((other) => lieOver(it, other))) this.#put(it);
      });
    over.forEach((it) => this.#put(it));
    return this.#boxes;
  }

  #put(it: Written): void {
    const { spot, under, letters: share, color } = it;
    if (!isIn(it, this.#sigma.getDimensions(), spot.w, spot.h)) return;
    this.#pen.block(spot, it, under, { share, color });
    const [width, height] = [share * spot.w, share * spot.h];
    this.#boxes.push({ x: it.x, y: it.y, width, height });
  }

  // The place of its name: a node may be hidden since the names were chosen, or be called otherwise
  #keptOf(key: string): Kept | undefined {
    const graph = this.#sigma.getGraph();
    const kept = this.#now.placed().get(key);
    const isSame =
      graph.hasNode(key) &&
      graph.getNodeAttribute(key, "label") === kept?.label;
    return isSame ? kept : undefined;
  }

  // What is at rest
  #resting(key: string, spot: Standing): Written | undefined {
    const graph = this.#sigma.getGraph();
    if (!this.#keptOf(key) || this.#sigma.getNodeState(key).muted)
      return undefined;
    const { share, way } = this.#now;
    const letters = this.#now.letters();
    const node = graph.getNodeAttributes(key);
    const at = placeOf(this.#sigma, node, spot, share(), letters);
    const plain = spot.ground ? "plate" : "nothing";
    const under = way() === "pills" ? "pill" : plain;
    return { ...at, spot, letters, under, color: node.color };
  }

  #singled(shows: Shows, current?: string): Map<string, Written> {
    const ranks = this.#sigma
      .getGraph()
      .mapNodes((key, { label, box }) => ({
        key,
        label,
        box,
        rank: rankOf(this.#sigma.getNodeState(key), key === current),
      }))
      .filter(({ rank, label }) => rank >= 0 && label.trim() !== "")
      // Of a box only the name that does not stand whole in it
      .filter(({ key, box }) => !box || (box.isCut && this.#isSeen(key, box)))
      .sort((a, b) => a.rank - b.rank);
    const { placed, way } = this.#now;
    const keys = new Set(ranks.map(({ key }) => this.#called(key)));
    this.#stands.begin([placed(), way()], keys);
    return new Map(
      ranks.map(({ key, box }) => [
        key,
        box
          ? this.#offBox(key, box)
          : this.#single(key, key === current, shows),
      ]),
    );
  }

  #isSeen(key: string, { w, h }: DrawnBox): boolean {
    const [sigma, share] = [this.#sigma, this.#now.share()];
    const at = sigma.graphToViewport(sigma.getGraph().getNodeAttributes(key));
    return isIn(at, sigma.getDimensions(), share * w, share * h);
  }

  // The whole name of a box that is in view, off it and in view too
  #offBox(key: string, box: DrawnBox): Written {
    const sigma = this.#sigma;
    const node = sigma.getGraph().getNodeAttributes(key);
    const [at, share] = [sigma.graphToViewport(node), this.#now.share()];
    const whole = asRead(String(node.node.label ?? ""));
    // Elsewhere less of it is drawn: here only where it could not be broken into lines
    const name = UNBROKEN.test(whole) ? node.label : whole;
    const found = box.stand(name, this.#now.text(), { at, share });
    const { spot } = found;
    const view = sigma.getDimensions();
    return {
      ...inside(found, view, spot.w, spot.h),
      spot,
      ...{ letters: 1, color: node.color },
      under: this.#now.way() === "pills" ? "strong pill" : "plate",
    };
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
      ...(isSeen ? inside(at, view, now.w, now.h) : at),
      ...{ spot: now, letters: 1, color: node.color },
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

  // At the side where it stood when it was singled out: with the lines that it has there by now, if it does not stand
  // elsewhere closer up
  #standOf(key: string, isWhole: boolean, shows: Shows): Stand {
    const kept = this.#keptOf(key);
    // With labels off nobody sees where it is at rest
    const isOff = this.#now.way() === "off";
    const rest = isOff ? undefined : restOf(kept, isWhole, shows);
    if (!this.#isNear(key)) return closerUp(kept);
    const first = this.#stands.of(
      this.#called(key),
      () => rest ?? this.#freeOf(key) ?? closerUp(kept),
    );
    return rest?.side === first.side ? rest : first;
  }

  // A node with its name: with another one it is singled out anew
  #called(key: string): string {
    return `${key} ${this.#sigma.getGraph().getNodeAttribute(key, "label")}`;
  }

  // Whether some of its name may be in view
  #isNear(key: string): boolean {
    const node = this.#sigma.getGraph().getNodeAttributes(key);
    const at = this.#sigma.graphToViewport(node);
    return isIn(at, this.#sigma.getDimensions(), 2 * REACH, 2 * REACH);
  }

  // Rather where all of it is in view, but its node may still be out of view and come into it
  #freeOf(key: string): Stand | undefined {
    const sigma = this.#sigma;
    const node = sigma.getGraph().getNodeAttributes(key);
    const [view, text] = [sigma.getDimensions(), this.#now.text()];
    const own = [size(node, sigma.getNodeState(key)), this.#ownShare(key)];
    const free = this.#now.freeFor(key, node.label);
    const seen = free.find(({ side, lines }) => {
      const spot = spotAt(side, blockOf(lines, text), own[0]);
      const at = placeOf(sigma, node, spot, own[1]);
      const { x, y } = inside(at, view, spot.w, spot.h);
      return x === at.x && y === at.y;
    });
    return seen ?? free[0];
  }
}
