// Writes the names of the nodes that are in view.
import type { DrawnGraph, DrawnNode } from "../graph.ts";
import type { Pen } from "../label-pen.ts";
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
  readonly ground: boolean;
}

const size = ofNode("size");
// Between a name that is singled out and what else is there
const FREE = 4;

// The states of a node whose name shows in any case, from the lowest to the highest, which is written last; -1 for none
const rankOf = (
  { isHovered, spotlit, selected }: NodeState,
  isCurrent: boolean,
): number => [selected, spotlit, isCurrent, isHovered].lastIndexOf(true);

// Of these a name that is cut at rest is written whole
const isRead = ({ isHovered, selected }: NodeState, isCurrent: boolean) =>
  isHovered || selected || isCurrent;

type Shows = (spot: Standing) => boolean;
// As a name is written now: closer it may be there in full
const shownOf = ({ spot }: Kept, shows: Shows): Standing | undefined =>
  [spot, spot.short].find((one) => one && shows(one));

const isNear = (at: number, reach: number, long: number) =>
  at + reach > 0 && at - reach < long;
const isIn = ({ x, y }: Place, { width, height }: Sides, w = 0, h = 0) =>
  isNear(x, w / 2, width) && isNear(y, h / 2, height);

const lieOver = (a: Written, b: Written): boolean =>
  Math.abs(a.x - b.x) <
    (a.letters * a.spot.w + b.letters * b.spot.w) / 2 + FREE &&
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

// A name that is singled out, on a ground, and in view as long as its node is
function single(
  sigma: Seen,
  text: Text,
  key: string,
  share: number,
  isWhole: boolean,
  { side, lines }: Pick<Standing, "side" | "lines"> = NOWHERE,
): Written {
  const node = sigma.getGraph().getNodeAttributes(key);
  const block = blockAt(node.label, text, lines, isWhole);
  const now = spotAt(side, block, size(node, sigma.getNodeState(key)));
  const own = radiusIn(sigma, key, share) / size(node, sigma.getNodeState(key));
  const at = placeOf(sigma, node, now, own);
  const view = sigma.getDimensions();
  const isSeen = isIn(sigma.graphToViewport(node), view);
  const { x, y } = isSeen
    ? {
        x: inside(at.x, now.w, view.width),
        y: inside(at.y, now.h, view.height),
      }
    : at;
  return { x, y, spot: now, ground: true, letters: 1 };
}

/** What is asked for each time the names are written */
interface Now {
  readonly text: () => Text;
  /** Of their size, that nodes are drawn at, and that letters have */
  readonly share: () => number;
  readonly letters: () => number;
  readonly placed: () => ReadonlyMap<string, Kept>;
}

/** What writes the names of the nodes: those last that are singled out, to which others give way */
export function writer(
  sigma: Seen,
  pen: Pen,
  { text, share, letters, placed }: Now,
) {
  const singleOf = (key: string, isCurrent: boolean, shows: Shows): Written => {
    const kept = placed().get(key);
    const isWhole = isRead(sigma.getNodeState(key), isCurrent);
    const now = kept && !isWhole ? shownOf(kept, shows) : undefined;
    return single(sigma, text(), key, share(), isWhole, now ?? kept?.spot);
  };
  const singled = (shows: Shows, current?: string): Map<string, Written> => {
    const ranks = sigma
      .getGraph()
      .mapNodes((key, { label }) => ({
        key,
        label,
        rank: rankOf(sigma.getNodeState(key), key === current),
      }))
      .filter(({ rank, label }) => rank >= 0 && label.trim() !== "")
      .sort((a, b) => a.rank - b.rank);
    return new Map(
      ranks.map(({ key }) => [key, singleOf(key, key === current, shows)]),
    );
  };
  // What is at rest: a node may be hidden since the names were chosen
  const resting = (key: string, spot: Standing): Written | undefined => {
    const graph = sigma.getGraph();
    if (!graph.hasNode(key) || sigma.getNodeState(key).muted) return undefined;
    const node = graph.getNodeAttributes(key);
    const at = placeOf(sigma, node, spot, share(), letters());
    return { ...at, spot, ground: spot.ground, letters: letters() };
  };
  return (shows: Shows, current: string | undefined) => {
    const view = sigma.getDimensions();
    const write = (it: Written) => {
      const { w, h } = it.spot;
      if (isIn(it, view, w, h)) pen.block(it.spot, it, it.ground, it.letters);
    };
    const first = singled(shows, current);
    const over = [...first.values()];
    placed().forEach((kept, key) => {
      const now = shownOf(kept, shows);
      if (!now || first.has(key)) return;
      const it = resting(key, now);
      if (it && !over.some((other) => lieOver(it, other))) write(it);
    });
    over.forEach(write);
  };
}
