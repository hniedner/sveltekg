// All that only a graph with boxes needs: loaded when its data first have one (layout/loaded.ts).
import type { GraphData } from "../data.ts";
import type { Sight } from "../edge-look.ts";
import type { GraphColor } from "../types.ts";
import { channelsOf, WHITE, written } from "../colours.js";
import { over, rgbOf } from "../ground.js";
import type { Ruler } from "../label-pen.ts";
import { shorten, written as drawn } from "../label-text.js";
import { Box, ACROSS, inkOn } from "./box.js";
import { checkedBoxes } from "./check.js";
import type { Sized } from "./drawn.ts";
import { broken } from "./lines.js";
import type { BoxStyles } from "./styles.ts";
import { Warnings } from "./warnings.js";

// The widest box where nothing is said
const WIDTH = 180;
// The corners, in pixels at 1:1
const ROUND = 6;

type Checked = ReturnType<typeof checkedBoxes>;

function measured(
  { nodes }: GraphData,
  boxes: Pick<BoxStyles, "note">,
  checked: Checked,
  { width, height }: Ruler,
): Map<string, Box> {
  const cut = (text: string, most: number) => shorten(text, width, most);
  const found = new Map<string, Box>();
  for (const node of nodes) {
    const style = checked.of(node);
    if (!style) continue;
    const most = (style.maxWidth ?? WIDTH) - 2 * ACROSS;
    const name = broken(drawn(node.label), width, cut, most);
    const note = style.noteBy === undefined ? undefined : boxes.note(node);
    found.set(node.id, new Box(name, note, width, height));
  }
  return found;
}

type Surface = Sight["surface"];

// Over the ground, so that no line under it shows through
const covering = (color: string, surface: Surface = WHITE): string => {
  const alpha = channelsOf(color)[3] ?? 1;
  return alpha === 1 ? color : written(over(color, rgbOf(surface)));
};

type Dress = Sized["dress"];
type States = Parameters<Dress>[1]["states"];

// A state changes its colours, never its size
const stated = (states: States, surface: Surface): States => {
  const one = ({
    color,
    borderColor,
    borderWidth,
  }: States["muted"]): States["muted"] => ({
    ...(color !== undefined && { color: covering(color, surface) }),
    ...(borderColor !== undefined && { borderColor }),
    ...(borderWidth !== undefined && { borderWidth }),
  });
  const { hovered, selected, muted } = states;
  return { hovered: one(hovered), selected: one(selected), muted: one(muted) };
};

const sideIn = (color: GraphColor | undefined, ground: Sight["ground"]) =>
  typeof color === "object" ? color[ground] : color;

function dressOf(of: Sized["of"], boxes: Checked): Dress {
  return (node, look, { ground, surface }) => {
    const box = of(node.id);
    if (!box) return {};
    const size = Math.max(box.w, box.h) / 2;
    const ink = sideIn(boxes.of(node)!.textColor, ground);
    const fill = covering(look.color, surface);
    const isBare = (channelsOf(look.color)[3] ?? 1) === 0;
    return {
      box,
      size,
      boxRatio: box.w / box.h,
      boxCorner: Math.min(1, ROUND / size),
      ink,
      mapColor: isBare ? (ink ?? inkOn(fill)) : undefined,
      color: fill,
      states: stated(look.states, surface),
    };
  };
}

/** The boxes of one component */
export class Sizer {
  readonly #warnings = new Warnings();

  measure(data: GraphData, boxes: BoxStyles, ruler: Ruler): Sized {
    const checked = checkedBoxes(boxes.given, data);
    const found = measured(data, boxes, checked, ruler);
    const of: Sized["of"] = (id) => found.get(id);
    this.#warnings.colors(data, { ...boxes, of: checked.of });
    return {
      isAny: found.size > 0,
      issues: checked.issues,
      data,
      of,
      dress: dressOf(of, checked),
      key: [...found].map(([id, { w, h }]) => `${id} ${w} ${h}`).join("\n"),
      placed: (places) => this.#warnings.places(places, of),
    };
  }
}
