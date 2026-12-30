<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
    type ResolvedLayout,
  } from "@coding_doc/sveltekg";

  // The page about the files a layout is fetched with, synthetic data: a star, which it shows radial and nothing else
  // at first. Each node has a colour of its own. What each graph reports is listed.
  const COLOURS: Record<string, string> = {
    top: "#00a000",
    child: "#d00000",
    parent: "#0000d0",
    fourth: "#d000d0",
  };
  const nodes: GraphNode[] = Object.keys(COLOURS).map((id) => ({
    id,
    label: "",
  }));
  const edges: GraphEdge[] = ["child", "parent", "fourth"].map((id) => ({
    source: id,
    target: "top",
    type: "is_a",
  }));
  const LAYOUTS = { Radial: "radial", Force: "force", Hierarchy: "hierarchy" };

  // From the address, so that the first picture has it
  const spotlight = new URLSearchParams(location.search).get("spotlight");

  let layout = $state<GraphLayout>("radial");
  let graphs = $state.raw(["First"]);
  const reports = $state<Record<string, (ResolvedLayout | undefined)[]>>({
    First: [],
    Second: [],
  });
</script>

<main>
  <h1>SvelteKG test site: layouts that are fetched</h1>
  {#each Object.entries(LAYOUTS) as [name, chosen] (name)}
    <button type="button" onclick={() => (layout = chosen as GraphLayout)}>
      {name}
    </button>
  {/each}
  <button type="button" onclick={() => (graphs = ["First", "Second"])}>
    Add a second graph
  </button>
  {#each graphs as graph (graph)}
    <GraphView
      {nodes}
      {edges}
      label={graph}
      {layout}
      spotlight={spotlight ?? undefined}
      graphStyle={{ node: { size: 15 }, edge: { color: "#999999", width: 2 } }}
      nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
      onlayout={(inForce: ResolvedLayout | undefined) =>
        reports[graph].push(inForce)}
    />
    <ul aria-label="Layouts of the {graph.toLowerCase()} graph">
      {#each reports[graph] as report, index (index)}
        <li>{report}</li>
      {/each}
    </ul>
  {/each}
</main>
