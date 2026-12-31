// How nodes, the heads of arrows and the way from a node to its name grow as the view comes closer: in a crowd seen from
// afar nodes are dots, then they grow with the distances until they have their size.
import { DOT, DOTTED } from "../legible.js";

/** Between two zooms things have the share `at` of their size, and `by` more for each zoom of 1 */
export interface Phase {
  readonly from: number;
  readonly to: number;
  readonly at: number;
  readonly by: number;
}

// Further than any view, where nodes are smaller than dots
const AFAR = 1e4;

const GROWN = { at: 1, by: 0 };

/**
 * The phases from the closest to the furthest. `share` tells it for the camera's ratio, which is 1 at the zoom `whole`;
 * `size` is the usual radius of a node, which is drawn as a dot as long as there is room for that
 */
export function phasesOf(
  share: (ratio: number) => number,
  whole: number,
  size: number,
  isScaled?: () => boolean,
): readonly Phase[] {
  // Drawn to scale all grows with the distances, at every zoom
  if (isScaled?.())
    return [{ from: 0, to: Infinity, at: 0, by: share(1) / whole }];
  const far = share(AFAR);
  if (far >= 1) return [{ from: 0, to: Infinity, ...GROWN }];
  const by = (far * AFAR) / DOTTED / whole;
  const dot = Math.min(1, DOT / size);
  return [
    { from: 1 / by, to: Infinity, ...GROWN },
    { from: dot / by, to: 1 / by, at: 0, by },
    { from: dot / by / DOTTED, to: dot / by, at: dot, by: 0 },
    { from: 0, to: dot / by / DOTTED, at: 0, by: DOTTED * by },
  ];
}

/** Those that are seen at a zoom or closer */
export const phasesFrom = (phases: readonly Phase[], zoom: number) =>
  phases.filter(({ to }) => to > zoom);

/** The share at a zoom */
export function shareIn(phases: readonly Phase[], zoom: number): number {
  const { at, by } = phases.find(({ from }) => from <= zoom)!;
  return at + by * zoom;
}

/** The closest zoom at which something is so, which `within` answers for one phase; 0 if it is at none closer than `than` */
export function lastIn(
  phases: readonly Phase[],
  than: number,
  within: (phase: Phase) => number,
): number {
  for (const phase of phases) {
    if (phase.to <= than) return 0;
    const last = Math.min(phase.to, within(phase));
    if (last > phase.from) return last;
  }
  return 0;
}
