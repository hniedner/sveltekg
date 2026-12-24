// The layout libraries are CommonJS, whose types and modules disagree about the default export. Their single iterations
// are no part of their documented interface; a test holds what is made of them to the documented whole
// (docs/decisions/002-graph-stack.md).
import type { UndirectedGraph } from "graphology";
import forceAtlas2Module from "graphology-layout-forceatlas2";
import forceDefaults from "graphology-layout-forceatlas2/defaults.js";
import forceHelpers from "graphology-layout-forceatlas2/helpers.js";
import forceIterate from "graphology-layout-forceatlas2/iterate.js";

export const forceAtlas2 =
  forceAtlas2Module as unknown as typeof forceAtlas2Module.default;

interface ForceArrays {
  nodes: Float32Array;
  edges: Float32Array;
}

export const forceStep = {
  arrays: (graph: UndirectedGraph): ForceArrays =>
    forceHelpers.graphToByteArrays(graph, () => 1),
  /** One iteration, in place */
  run(settings: object, nodes: Float32Array, edges: Float32Array): void {
    forceIterate({ ...forceDefaults, ...settings }, nodes, edges);
  },
};
