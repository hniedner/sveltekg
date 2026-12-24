// What a part that an application lays over the drawing finds of the graph it is in.
import { getContext, setContext } from "svelte";
import type { Drawing } from "./drawing-types.ts";
import type { GraphViewMessages } from "./types.ts";

export interface Over {
  /** Undefined while there is none */
  readonly drawing: () => Drawing | undefined;
  /**
   * The drawing is out of sight, as its nodes are still on their way or the browser has taken it away: so is what lies
   * over it, but in its place
   */
  readonly unseen: () => boolean;
  readonly words: () => GraphViewMessages;
}

const KEY = Symbol("SvelteKG");

/** To be called while GraphView is made */
export const setOver = (over: Over): Over => setContext(KEY, over);

export function getOver(part: string): Over {
  const over = getContext<Over | undefined>(KEY);
  if (!over) throw new Error(`${part} belongs between the tags of GraphView.`);
  return over;
}
