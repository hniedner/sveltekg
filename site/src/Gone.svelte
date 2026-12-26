<script lang="ts">
  import {
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // Lists whose focused or only entry goes by itself, as with data that a server is asked for again, synthetic data.
  // F2 takes the node Lung and puts another match in the place of the only one; F4 takes the edges
  let nodes = $state.raw<GraphNode[]>([
    { id: "heart", label: "Heart" },
    { id: "lung", label: "Lung" },
    { id: "chest", label: "Chest" },
  ]);
  let edges = $state.raw<GraphEdge[]>([
    { source: "heart", target: "chest" },
    { source: "lung", target: "chest" },
  ]);
  let found = $state.raw<GraphNode[]>([{ id: "valve", label: "Heart valve" }]);
  const heard = $state<string[]>([]);

  function onkeydown({ key }: KeyboardEvent): void {
    if (key === "F4") edges = [];
    if (key !== "F2") return;
    nodes = nodes.filter(({ id }) => id !== "lung");
    edges = edges.filter(({ source }) => source !== "lung");
    found = [{ id: "sound", label: "Heart sound" }];
  }
</script>

<svelte:window {onkeydown} />

<main>
  <h1>SvelteKG test site: entries that go</h1>
  <GraphSearch
    nodes={found}
    onchoose={({ label }: GraphNode) => heard.push(label)}
  />
  <GraphView
    {nodes}
    {edges}
    label="Gone"
    layout="grid"
    onnodeclick={({ label }: GraphNode) => heard.push(label)}
    onnodecontextmenu={({ label }: GraphNode) => heard.push(`menu ${label}`)}
  />
  <output>heard: {heard.join(", ")}</output>
</main>
