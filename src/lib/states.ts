import { keysIn, knownAs, type GraphData } from "./data.js";
import { neighbours } from "./layout/place.js";
import type { GraphEdge } from "./types.ts";

export interface Marks {
  /** Ids of nodes; an unknown one is none of them */
  readonly selected?: readonly string[] | undefined;
  /** The id of a node, or a list of them; with unknown ones alone there is no spotlight */
  readonly spotlight?: string | readonly string[] | undefined;
}

// What is in the spotlight, and what it does not mute: one node and its neighbours, or of a list those nodes alone.
// Undefined where none of them is there
function lit(data: GraphData, spotlight: Marks["spotlight"]) {
  if (spotlight === undefined) return undefined;
  const near = neighbours(data);
  const named = [spotlight].flat().filter((id) => near.has(id));
  if (named.length === 0) return undefined;
  const others = typeof spotlight === "string" ? near.get(spotlight)! : [];
  return { named: new Set(named), kept: new Set([...named, ...others]) };
}

/** By id, whether each node is selected, is in the spotlight, or is muted by it */
export function nodeStates(
  data: GraphData,
  { selected = [], spotlight }: Marks,
): ReadonlyMap<
  string,
  { selected: boolean; spotlit: boolean; muted: boolean }
> {
  const chosen = new Set(selected);
  const light = lit(data, spotlight);
  return new Map(
    data.nodes.map(({ id }) => [
      id,
      {
        selected: chosen.has(id),
        spotlit: light?.named.has(id) ?? false,
        muted: light !== undefined && !light.kept.has(id),
      },
    ]),
  );
}

/** Whether the spotlight mutes each edge, in the order of the data */
export function edgeMuted(
  data: GraphData,
  spotlight?: Marks["spotlight"],
): boolean[] {
  const kept = lit(data, spotlight)?.kept;
  const isMuted = ({ source, target }: GraphEdge) =>
    kept !== undefined && !(kept.has(source) && kept.has(target));
  return data.edges.map(isMuted);
}

/** Both, as the drawing is told them. `selected` holds keys by now, the spotlight is as the application has given it */
export function marksOf(
  data: GraphData,
  { selected, spotlight: given }: Marks,
) {
  const isList = typeof given === "object" && given !== null;
  const spotlight = isList ? keysIn(given) : knownAs(given);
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
