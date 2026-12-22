/** Whether the user prefers no motion, by now */
export const isStill = (): boolean =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
