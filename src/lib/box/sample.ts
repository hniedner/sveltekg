// The legend's sample of boxes: a rounded rectangle with their fill and border, or of text alone one in the text's colour.
import { channelsOf } from "../colours.js";
import type { Sided } from "../ground.ts";
import type { NodeStyle } from "../types.ts";

// Half the sides of the sample, and its corners
const [ACROSS, UP, ROUND] = [11, 7, 3];
// Its border is no wider than this, in pixels
const WIDEST = 3;

const rounded = (inset: number): string => {
  const [x, y] = [ACROSS - inset, UP - inset];
  const r = Math.max(0, ROUND - inset);
  const turn = (toX: number, toY: number) => `A${r} ${r} 0 0 1 ${toX} ${toY}`;
  return [
    `M${r - x} ${-y}H${x - r}${turn(x, r - y)}V${y - r}${turn(x - r, y)}`,
    `H${r - x}${turn(-x, y - r)}V${r - y}${turn(r - x, -y)}Z`,
  ].join("");
};

const isUnseen = (color: string) => (channelsOf(color)[3] ?? 1) === 0;

export function boxSample(
  { color, borderColor, borderWidth }: Sided<NodeStyle>,
  textColor: string | undefined,
): { d: string; fill: string }[] {
  const whole = rounded(0);
  if (isUnseen(color) && borderWidth === 0)
    return [{ d: whole, fill: textColor ?? "currentColor" }];
  const filled = [{ d: whole, fill: color }];
  if (borderWidth === 0) return filled;
  const ring = whole + rounded(Math.min(borderWidth, WIDEST));
  return [...filled, { d: ring, fill: borderColor }];
}
