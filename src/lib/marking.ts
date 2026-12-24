// Marks nodes and edges of the drawing with their states, by id and by the edges' order: what the application says of
// them, and which node is pointed at.
import type { Drawn } from "./drawing.ts";
import type { Drawing } from "./drawing-types.ts";
import { keyOf, type Keys } from "./graph.js";
import type { labels } from "./labels.ts";
import type { keepSingles } from "./legible.ts";
import { pointing } from "./pointing.js";
import { singlesOf } from "./states.js";
import type { GraphNode } from "./types.ts";

export function marking(
  sigma: Drawn,
  keys: Keys,
  nodeAt: (key: string) => GraphNode | undefined,
  singles: Pick<ReturnType<typeof keepSingles>, "mark" | "hover">,
  written: Pick<ReturnType<typeof labels>, "current">,
) {
  const pointed = pointing(sigma, nodeAt, (all) => singles.hover(...all));
  const marks: Pick<Drawing, "mark" | "current" | "point" | "onPoint"> = {
    mark(nodes, edgeMuted) {
      nodes.forEach((state, id) => sigma.setNodeState(keys.of(id), state));
      singles.mark(singlesOf(nodes).map((id) => keys.of(id)));
      // An edge that is there several times is drawn once
      sigma
        .getGraph()
        .forEachEdge((key) =>
          sigma.setEdgeState(key, { muted: edgeMuted[Number(key)] }),
        );
    },
    current(id) {
      const key = keyOf(keys, id);
      written.current(key);
      pointed.ring(key);
    },
    point: (id) => pointed.point(keyOf(keys, id)),
    onPoint: (listener) => pointed.hear(listener),
  };
  return { marks, pointed };
}
