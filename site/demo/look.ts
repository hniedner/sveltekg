import type { GraphStyle } from "@coding_doc/sveltekg";

// Colours that show on a light and on a dark page alike
export const graphStyle: GraphStyle = {
  node: { size: 8 },
  edge: { width: 1.5 },
  nodeTypes: {
    system: { color: "#6366f1", shape: "rectangle", size: 12 },
    organ: { color: "#dc2626", size: 10 },
    part: { color: "#ea580c", shape: "diamond" },
    bone: { color: "#64748b", shape: "square" },
    muscle: { color: "#db2777", shape: "octagon" },
    vessel: { color: "#0284c7" },
    nerve: { color: "#a16207", shape: "triangle" },
  },
  edgeTypes: {
    "part of": { color: "#94a3b8" },
    supplies: { color: "#dc2626", width: 2.5 },
    drains: { color: "#0284c7", width: 2.5 },
    serves: { color: "#a16207", width: 2.5 },
    steers: { color: "#7c3aed", width: 2.5 },
    makes: { color: "#ea580c", width: 2.5 },
    "lies in": { color: "#0f766e", width: 2.5 },
  },
};
