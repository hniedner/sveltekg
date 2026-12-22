/** Whether the user prefers no motion, by now */
export const prefersStill = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
