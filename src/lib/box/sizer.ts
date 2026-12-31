// All that only a graph with boxes needs: loaded when its data first have one (layout/loaded.ts).
import type { GraphData } from "../data.ts";
import type { Sight } from "../edge-look.ts";
import type { GraphColor } from "../types.ts";
import type { Ruler } from "../label-pen.ts";
import { ACROSS, Box, inkOn, ROUND } from "./box.js";
import { checkedBoxes } from "./check.js";
import type { Sized } from "./drawn.ts";
import { broken } from "./lines.js";
import type { BoxStyles } from "./styles.ts";
import type { Tools } from "./tools.ts";
import { Warnings } from "./warnings.js";

// The widest box where nothing is said
const WIDTH = 180;

type Checked = ReturnType<typeof checkedBoxes>;

function measured(
  tools: Tools,
  { nodes }: GraphData,
  boxes: Pick<BoxStyles, "note">,
  checked: Checked,
  { width, height }: Ruler,
): Map<string, Box> {
  const { shorten, writeText } = tools;
  const cut = (text: string, most: number) => shorten(text, width, most);
  const found = new Map<string, Box>();
  for (const node of nodes) {
    const style = checked.of(node);
    if (!style) continue;
    const most = (style.maxWidth ?? WIDTH) - 2 * ACROSS;
    const name = broken(writeText(node.label), width, cut, most);
    const note = style.noteBy === undefined ? undefined : boxes.note(node);
    found.set(node.id, new Box(tools, name, note, width, height));
  }
  return found;
}

type Surface = Sight["surface"];

// Over the ground, so that no line under it shows through
const coveringOn = (tools: Tools, surface: Surface) => (color: string) => {
  const { channelsOf, over, rgbOf, WHITE, writeColor } = tools;
  const alpha = channelsOf(color)[3] ?? 1;
  return alpha === 1 ? color : writeColor(over(color, rgbOf(surface ?? WHITE)));
};

type Dress = Sized["dress"];
type States = Parameters<Dress>[1]["states"];

// A state changes its colours, never its size
const stated = (
  states: States,
  covering: ReturnType<typeof coveringOn>,
): States => {
  const one = ({
    color,
    borderColor,
    borderWidth,
  }: States["muted"]): States["muted"] => ({
    ...(color !== undefined && { color: covering(color) }),
    ...(borderColor !== undefined && { borderColor }),
    ...(borderWidth !== undefined && { borderWidth }),
  });
  const { hovered, selected, muted } = states;
  return { hovered: one(hovered), selected: one(selected), muted: one(muted) };
};

const sideIn = (color: GraphColor | undefined, ground: Sight["ground"]) =>
  typeof color === "object" ? color[ground] : color;

function dressOf(tools: Tools, of: Sized["of"], boxes: Checked): Dress {
  return (node, look, { ground, surface }) => {
    const box = of(node.id);
    if (!box) return {};
    const size = Math.max(box.w, box.h) / 2;
    const ink = sideIn(boxes.of(node)!.textColor, ground);
    const covering = coveringOn(tools, surface);
    const fill = covering(look.color);
    const isBare = (tools.channelsOf(look.color)[3] ?? 1) === 0;
    return {
      box,
      size,
      boxRatio: box.w / box.h,
      boxCorner: Math.min(1, ROUND / size),
      ink,
      mapColor: isBare ? (ink ?? inkOn(tools, fill)) : undefined,
      color: fill,
      states: stated(look.states, covering),
    };
  };
}

/** The boxes of one component */
export class Sizer {
  readonly #tools: Tools;
  readonly #warnings: Warnings;

  constructor(tools: Tools) {
    this.#tools = tools;
    this.#warnings = new Warnings(tools);
  }

  measure(data: GraphData, boxes: BoxStyles, ruler: Ruler): Sized {
    const checked = checkedBoxes(this.#tools, boxes.given, data);
    const found = measured(this.#tools, data, boxes, checked, ruler);
    const of: Sized["of"] = (id) => found.get(id);
    this.#warnings.colors(data, { ...boxes, of: checked.of });
    return {
      isAny: found.size > 0,
      issues: checked.issues,
      data,
      of,
      dress: dressOf(this.#tools, of, checked),
      key: [...found].map(([id, { w, h }]) => `${id} ${w} ${h}`).join("\n"),
      placed: (places) => this.#warnings.places(places, of),
    };
  }
}
