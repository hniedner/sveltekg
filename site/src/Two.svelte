<script lang="ts">
  import {
    GraphMinimap,
    GraphSearch,
    GraphView,
    type DataIssue,
    type GraphNode,
    type LayoutFunction,
  } from "@coding_doc/sveltekg";

  // Two graphs of the very same data and the very same layout function, synthetic. Each has its own colours, hides
  // another node, and is told of the faults in the data: nothing of one may show in the other
  const nodes: GraphNode[] = [
    { id: "a", label: "Heart" },
    { id: "b", label: "Aorta" },
    { id: "c", label: "Valve" },
    { id: "a", label: "Heart again" },
  ];
  const edges = [
    { source: "a", target: "b" },
    { source: "b", target: "c" },
  ];
  const layout: LayoutFunction = ({ nodes }) =>
    new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 60 * (i % 2) }]));

  const graphs = [
    { label: "First", color: "#d00000", hidden: "c" },
    { label: "Second", color: "#0000d0", hidden: "a" },
  ];
  const told = $state<string[]>([]);
  const hear = (label: string) => (issue: DataIssue) =>
    void told.push(`${label}: ${issue.kind}`);
</script>

<main>
  <h1>SvelteKG test site: two graphs</h1>
  {#each graphs as { label, color, hidden } (label)}
    {@const isShown = ({ id }: GraphNode) => id !== hidden}
    <section aria-label={label}>
      <GraphSearch
        nodes={nodes.slice(0, 3).filter(isShown)}
        onchoose={() => undefined}
      />
      <GraphView
        {nodes}
        {edges}
        {label}
        {layout}
        graphStyle={{ node: { color, size: 14 } }}
        showNode={isShown}
        ondataissue={hear(label)}
      >
        <GraphMinimap />
      </GraphView>
    </section>
  {/each}
  <ul aria-label="Issues">
    {#each told as issue, index (index)}
      <li>{issue}</li>
    {/each}
  </ul>
</main>
