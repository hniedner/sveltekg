import { knownAs, type GraphData } from "./data.js";
import { neighbours } from "./layout/place.js";
import type { GraphEdge } from "./types.ts";

export interface Marks {
  /** Ids of nodes; an unknown one is none of them */
  readonly selected?: readonly string[] | undefined;
  /** The id of a node; with an unknown one there is no spotlight */
  readonly spotlight?: string | undefined;
}

// The node in the spotlight and its neighbours; undefined without one
function lit(data: GraphData, spotlight: string | undefined) {
  if (spotlight === undefined) return undefined;
  const near = neighbours(data).get(spotlight);
  return near && new Set([spotlight, ...near]);
}

/** By id, whether each node is selected, is the one in the spotlight, or is muted by it */
export function nodeStates(
  data: GraphData,
  { selected = [], spotlight }: Marks,
): ReadonlyMap<
  string,
  { selected: boolean; spotlit: boolean; muted: boolean }
> {
  const chosen = new Set(selected);
  const kept = lit(data, spotlight);
  return new Map(
    data.nodes.map(({ id }) => [
      id,
      {
        selected: chosen.has(id),
        spotlit: id === spotlight,
        muted: kept !== undefined && !kept.has(id),
      },
    ]),
  );
}

/** Whether the spotlight mutes each edge, in the order of the data */
export function edgeMuted(data: GraphData, spotlight?: string): boolean[] {
  const kept = lit(data, spotlight);
  const isMuted = ({ source, target }: GraphEdge) =>
    kept !== undefined && !(kept.has(source) && kept.has(target));
  return data.edges.map(isMuted);
}

/** Both, as the drawing is told them. `selected` holds keys by now, the spotlight is as the application has given it */
export function marksOf(
  data: GraphData,
  { selected, spotlight: given }: Marks,
) {
  const spotlight = knownAs(given);
  return [
    nodeStates(data, { selected, spotlight }),
    edgeMuted(data, spotlight),
  ] as const;
}

/** The ids of the nodes that are to be told from a crowd */
export const singlesOf = (states: ReturnType<typeof nodeStates>): string[] =>
  [...states]
    .filter(([, { selected, spotlit }]) => selected || spotlit)
    .map(([id]) => id);
