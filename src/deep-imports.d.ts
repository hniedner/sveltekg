// Modules of the layout libraries that they publish without types: one iteration, and the arrays it works on.
declare module "graphology-layout-forceatlas2/iterate.js" {
  const iterate: (
    settings: object,
    nodes: Float32Array,
    edges: Float32Array,
  ) => object;
  export default iterate;
}
declare module "graphology-layout-forceatlas2/helpers.js" {
  import type Graph from "graphology";
  const helpers: {
    graphToByteArrays(
      graph: Graph,
      weight: () => number,
    ): { nodes: Float32Array; edges: Float32Array };
  };
  export default helpers;
}
declare module "graphology-layout-forceatlas2/defaults.js" {
  const defaults: object;
  export default defaults;
}
declare module "graphology-layout-noverlap/iterate.js" {
  const iterate: (
    settings: object,
    nodes: Float32Array,
  ) => { converged: boolean };
  export default iterate;
}
declare module "graphology-layout-noverlap/defaults.js" {
  const defaults: object;
  export default defaults;
}
