// A graph of 32 made-up names, as long as those of a terminology, each with a number of its own: the first is the middle,
// the next three are its parents, the others its children. After changes of size in a crowded view some of them find no
// room again by themselves.
import type { GraphData } from "../src/lib/data.ts";

export const NAMES = [
  "0 Organ Rare Membrane",
  "1 Common Benign System Tissue Vessel",
  "2 Connective Disorder Region Region Abnormal",
  "3 Malignant Disorder Process",
  "4 Finding Connective Tissue",
  "5 Process Disorder Process Malignant Disorder",
  "6 Membrane Structure",
  "7 Vessel Benign Region Membrane",
  "8 Upper Membrane Rare Finding Tissue",
  "9 System System Process Upper Tissue",
  "10 Abnormal",
  "11 Tissue System Membrane",
  "12 Disorder Rare Disorder",
  "13 Finding",
  "14 Connective Common Finding Membrane",
  "15 Region",
  "16 Process",
  "17 Common Malignant Tissue",
  "18 Membrane",
  "19 Region",
  "20 Lower Common",
  "21 Vessel Lower Vessel Membrane Region",
  "22 Process Common Region",
  "23 Connective System",
  "24 Vessel Vessel Malignant Rare Finding",
  "25 Vessel",
  "26 Abnormal",
  "27 Connective Vessel Organ",
  "28 Disorder Structure Tissue Disorder",
  "29 Structure Organ Finding Vessel Upper",
  "30 Disorder Vessel Connective",
  "31 Organ Vessel Structure Connective Structure",
];
const nodes = NAMES.map((label, i) => ({ id: `n${i}`, label }));
export const RESIZE: GraphData = {
  nodes,
  edges: nodes
    .slice(1)
    .map(({ id }, i) =>
      i < 3
        ? { source: "n0", target: id, type: "is_a" }
        : { source: id, target: "n0", type: "is_a" },
    ),
};
