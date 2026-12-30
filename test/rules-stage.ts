// What the tests of the rules by column share.
import { channelsOf } from "../src/lib/colours.ts";
import type { GraphStyle } from "../src/lib/index.ts";

/** A graph's style with rules, also faulty ones, as unchecked data may have them */
export const styleWith = (more: object): GraphStyle => more;

/** Red, green and blue to the whole number, the transparency to the hundredth: the spelling is free */
export const channels = (color: string): number[] => {
  const [red, green, blue, alpha = 1] = channelsOf(color);
  return [red, green, blue, alpha];
};
