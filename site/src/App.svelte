<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // Synthetic data. A page is chosen by ?case=; without one it is the sample.
  interface Data {
    nodes: GraphNode[];
    edges: GraphEdge[];
  }
  const heart: GraphNode = { id: "heart", label: "Heart", type: "concept" };
  const organ: GraphNode = { id: "organ", label: "Organ", type: "concept" };
  const chest: GraphNode = { id: "chest", label: "Chest", type: "concept" };
  const lung: GraphNode = { id: "lung", label: "Lung", type: "concept" };
  const only = (node: GraphNode): Data => ({ nodes: [node], edges: [] });

  const sample: Data = {
    nodes: [heart, organ, chest],
    edges: [
      { source: "heart", target: "organ", type: "is_a" },
      { source: "heart", target: "chest", type: "part_of" },
    ],
  };
  const pages: Record<string, { label: string; steps: Data[] }> = {
    sample: { label: "Anatomy sample", steps: [sample] },
    single: { label: "Single node", steps: [only(heart)] },
    long: {
      label: "Long label",
      steps: [
        only({
          id: "long",
          label:
            "A synthetic concept whose label runs to exactly eighty characters for this page",
        }),
      ],
    },
    cjk: {
      label: "Non-Latin label",
      steps: [only({ id: "cjk", label: "心臓" })],
    },
    // One node, then three without edges, then another single node, then none
    change: {
      label: "Changing data",
      steps: [
        only(heart),
        { nodes: [heart, organ, chest], edges: [] },
        only(lung),
        { nodes: [], edges: [] },
      ],
    },
    // Ids that a plain object already has a value for, then ordinary data
    names: {
      label: "Built-in names",
      steps: [
        {
          nodes: [
            { id: "__proto__", label: "Proto" },
            { id: "constructor", label: "Constructor" },
          ],
          edges: [
            { source: "constructor", target: "__proto__" },
            { source: "__proto__", target: "constructor" },
          ],
        },
        only(heart),
      ],
    },
    toggle: {
      label: "Coming and going",
      steps: [only(heart), { nodes: [], edges: [] }],
    },
  };
  const chosen = new URLSearchParams(location.search).get("case");
  const page = pages[chosen ?? "sample"];
  // Only the page without a case has the buttons over its drawing, which the specs that look for any pixel would find
  const controls = chosen === null;

  let step = $state(0);
  let shown = $state(true);
  let narrow = $state(false);
  const clicks = $state<string[]>([]);
  const data = $derived(page.steps[step]);

  function onnodeclick(node: GraphNode): void {
    const own = data.nodes.includes(node);
    clicks.push(
      `${node.label}: ${own ? "the application's object" : "another object"}`,
    );
  }
</script>

<main>
  <h1>SvelteKG test site</h1>
  {#if page.steps.length > 1}
    <button
      type="button"
      onclick={() => (step = (step + 1) % page.steps.length)}
    >
      Replace the data
    </button>
    <button type="button" onclick={() => (shown = false)}>
      Remove the graph
    </button>
    <button type="button" onclick={() => (narrow = true)}>
      Narrow the graph
    </button>
  {/if}
  {#if shown}
    <div class={{ narrow }}>
      <GraphView
        nodes={data.nodes}
        edges={data.edges}
        label={page.label}
        {onnodeclick}
        {controls}
      />
    </div>
  {/if}
  <ul aria-label="Clicks">
    {#each clicks as click, index (index)}
      <li>{click}</li>
    {/each}
  </ul>
</main>
