// What a layout of the application's own is told of the sizes of its nodes and of the room there is.
import { knownAs, type GraphData } from "../data.js";
import type { Seen } from "../layout/seen.ts";
import { PADDING } from "../room.js";
import type { GraphNode } from "../types.ts";
import type { Room, Sized } from "./drawn.ts";
import type { BoxStyles } from "./styles.ts";

const NO_SIZE = { width: 0, height: 0 };
const within = (side: number) => Math.max(0, side - 2 * PADDING);

export function roomOf(
  data: GraphData,
  boxes: Pick<BoxStyles, "styleOf">,
  { width, height }: Seen["view"],
  sized?: Sized,
): Room {
  let byId: Map<string, GraphNode> | undefined;
  const sizeOf: Room["sizeOf"] = (id) => {
    byId ??= new Map(data.nodes.map((node) => [node.id, node]));
    const node = byId.get(knownAs(id));
    if (!node) return NO_SIZE;
    const box = sized?.of(node.id);
    if (box) return { width: box.w, height: box.h };
    const across = 2 * boxes.styleOf(node).size;
    return { width: across, height: across };
  };
  const view = { width: within(width), height: within(height) };
  return {
    ...{ sizeOf, view },
    // Without a box the layout is not asked again for either
    key: sized ? `${width} ${sized.key}` : "",
    boxes: sized,
    placed: sized?.placed ?? (() => undefined),
  };
}
