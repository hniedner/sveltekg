<script lang="ts">
  import type { GraphEdge, GraphNode } from "@coding_doc/sveltekg";
  import PaneAtRest from "./PaneAtRest.svelte";

  // The guide's component in a window, or in an element whose size the spec changes. Made-up names, as long as those of a
  // terminology, each with a number of its own: the first is the middle, the next three are its parents
  const NAMES = [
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
  const nodes = NAMES.map((label, i): GraphNode => ({ id: `n${i}`, label }));
  const edges = nodes
    .slice(1)
    .map(({ id }, i): GraphEdge =>
      i < 3 ? { source: "n0", target: id } : { source: id, target: "n0" },
    );
</script>

<main class="at-rest">
  <h1>SvelteKG test site: a pane at rest</h1>
  <PaneAtRest {nodes} {edges} />
</main>
