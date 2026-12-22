// The layout libraries with the types they have at run time. ForceAtlas2 and noverlap are CommonJS modules whose
// declarations put the function under `default`; dagre's declarations import files without their extension. TypeScript
// resolves neither as Node and the bundlers do.
import { graphlib, layout } from "@dagrejs/dagre";
import forceAtlas2Module from "graphology-layout-forceatlas2";
import noverlapModule from "graphology-layout-noverlap";

export const forceAtlas2 =
  forceAtlas2Module as unknown as typeof forceAtlas2Module.default;
export const noverlap =
  noverlapModule as unknown as typeof noverlapModule.default;

/** What is used of dagre's graph */
export interface RankedGraph {
  setGraph(label: {
    rankdir: string;
    nodesep: number;
    ranksep: number;
  }): unknown;
  setDefaultEdgeLabel(label: () => object): unknown;
  setNode(key: string, size: { width: number; height: number }): unknown;
  setEdge(source: string, target: string): unknown;
  node(key: string): { x: number; y: number };
}
export const newRankedGraph = (): RankedGraph =>
  new (graphlib as unknown as { Graph: new () => RankedGraph }).Graph();
/** Gives every node of the graph its place */
export const rank = layout as unknown as (graph: RankedGraph) => void;
