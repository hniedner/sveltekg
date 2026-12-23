<script lang="ts">
  import {
    GraphLayoutChooser,
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
    type ResolvedLayout,
  } from "@coding_doc/sveltekg";

  // The page with a chooser and the graph it is for, synthetic data: three in a circle, a chain and an edge back,
  // whose edges do not rank at first. Each node has a colour of its own, by which the browser specs find it. What the graph reports is listed.
  const COLOURS: Record<string, string> = {
    child: "#d00000",
    parent: "#0000d0",
    top: "#00a000",
  };
  const nodes: GraphNode[] = Object.keys(COLOURS).map((id) => ({
    id,
    label: "",
  }));
  const chain = (type: string): GraphEdge[] => [
    { source: "child", target: "parent", type },
    { source: "parent", target: "top", type },
    // With it the edges are no tree, so auto takes force until the type of the chain ranks
    { source: "top", target: "child", type: "back" },
  ];

  let edges = $state.raw(chain("part_of"));
  let hierarchyTypes = $state.raw(["is_a"]);
  let layout = $state<GraphLayout>("auto");
  let resolved = $state<ResolvedLayout>();
  const reports = $state<(ResolvedLayout | undefined)[]>([]);
  let graph = $state<{ relayout(): void }>();
</script>

<main>
  <h1>SvelteKG test site: chooser</h1>
  <button type="button" onclick={() => (edges = chain("is_a"))}>
    Make the edges rank
  </button>
  <button type="button" onclick={() => graph?.relayout()}>Lay out again</button>
  <button type="button" onclick={() => (hierarchyTypes = [])}>
    Let no type rank
  </button>
  <GraphLayoutChooser
    layouts={["auto", "force", "hierarchy", "grid"]}
    {layout}
    {resolved}
    onchoose={(chosen: GraphLayout) => (layout = chosen)}
  />
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Chooser"
    {layout}
    layoutOptions={{ hierarchyTypes, direction: "BT" }}
    graphStyle={{ node: { size: 15 }, edge: { color: "#999999", width: 2 } }}
    nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
    onlayout={(inForce: ResolvedLayout | undefined) => {
      resolved = inForce;
      reports.push(inForce);
    }}
  />
  <ul aria-label="Reported layouts">
    {#each reports as report, index (index)}
      <li>{report}</li>
    {/each}
  </ul>
</main>
