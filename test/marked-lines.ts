// The lines of the page about marks (site/src/Marks.svelte), of which the specs know where each runs and how it looks
// (site/browser/relation-marks.spec.ts). Synthetic data. Places are in pixels, y downwards, before the graph is fitted.
import type { LineKind } from "../src/lib/index.ts";

type Spot = readonly [x: number, y: number];
interface MarkedLine {
  readonly from: Spot;
  readonly to: Spot;
  readonly color: string;
  readonly width: number;
  /** Whether its kind has the mark */
  readonly struck: boolean;
  readonly line?: LineKind;
  readonly curved?: boolean;
}

export const LINES = {
  thin: {
    ...{ from: [0, 0], to: [300, 0] },
    ...{ color: "#a000a0", width: 1, struck: true },
  },
  usual: {
    ...{ from: [420, 0], to: [720, 0] },
    ...{ color: "#d00000", width: 4, struck: true },
  },
  wide: {
    ...{ from: [0, 70], to: [300, 70] },
    ...{ color: "#c06000", width: 10, struck: true },
  },
  // From right to left
  dashed: {
    ...{ from: [720, 70], to: [420, 70] },
    ...{ color: "#0060c0", width: 2, struck: true, line: "dashed" },
  },
  // Another node lies where the strokes are
  covered: {
    ...{ from: [0, 140], to: [300, 140] },
    ...{ color: "#a000a0", width: 2, struck: true },
  },
  plain: {
    ...{ from: [420, 140], to: [720, 140] },
    ...{ color: "#d00000", width: 2, struck: false },
  },
  // Two between the same nodes
  parallel: {
    ...{ from: [420, 230], to: [720, 230] },
    ...{ color: "#008000", width: 2, struck: true },
  },
  beside: {
    ...{ from: [420, 230], to: [720, 230] },
    ...{ color: "#d000d0", width: 2, struck: false },
  },
  curved: {
    ...{ from: [0, 260], to: [300, 260] },
    ...{ color: "#0060c0", width: 2, struck: true, curved: true },
  },
  short: {
    ...{ from: [0, 330], to: [36, 330] },
    ...{ color: "#d00000", width: 2, struck: true },
  },
  loop: {
    ...{ from: [570, 350], to: [570, 350] },
    ...{ color: "#a000a0", width: 2, struck: true },
  },
} as const satisfies Record<string, MarkedLine>;
export type Name = keyof typeof LINES;
export const NAMES = Object.keys(LINES) as Name[];
export const lineOf = (name: Name): MarkedLine => LINES[name];

/** The node on the strokes of a line */
export const OVER: Spot = [278, 140];

/** Two nodes near the middle have colours of their own: by them the others are found in a picture */
export const MARKERS = {
  left: { at: LINES.covered.to, color: "#0000ff" },
  right: { at: LINES.plain.from, color: "#00c0c0" },
} as const;

/** The radius of a node, and that of those of the wide line, whose arrow head would else have no room */
export const RADIUS = 8;
export const LARGE = 20;

/** The colours of the states of a line, and that of `usual` on a dark ground */
export const STATES = {
  hovered: "#00a000",
  selected: "#ff8000",
  muted: "#8070ff",
} as const;
export const ON_DARK = "#ffff00";
