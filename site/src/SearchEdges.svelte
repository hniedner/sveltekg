<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphSearch,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The page with a search over nodes and edges, synthetic data. "vessel" matches twelve nodes by their names and twelve
  // edges by their relation. F2 turns the order of the nodes round. ?case=search-edges-rtl is read from right to left, and search-edges-many has 5,000 nodes and
  // 10,000 edges.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const page = untrack(() => props.page);
  const many = page === "search-edges-many";

  const count = many ? 5000 : 12;
  const vessels: GraphNode[] = Array.from({ length: count }, (_, i) => ({
    id: `v${i + 1}`,
    label: `Vessel ${i + 1}`,
  }));
  let nodes = $state.raw<GraphNode[]>([
    ...vessels,
    { id: "mitral", label: "Mitral valve" },
    { id: "heart", label: "Heart" },
    { id: "valve", label: "Valve" },
  ]);
  const edges: GraphEdge[] = [
    { source: "mitral", target: "heart", label: "part of" },
    // Short enough for one line, by which the specs find the arrows
    { source: "valve", target: "heart", label: "joins" },
    ...Array.from({ length: many ? 10_000 : 12 }, (_, i) => ({
      source: `v${(i % count) + 1}`,
      target: i < count ? "heart" : "mitral",
      label: "vessel branch",
    })),
  ];

  const events = $state<string[]>([]);

  function onkeydown({ key }: KeyboardEvent): void {
    if (key === "F2") nodes = [...nodes].reverse();
  }
</script>

<svelte:window {onkeydown} />

<main dir={page === "search-edges-rtl" ? "rtl" : "ltr"}>
  <h1>SvelteKG test site: search for edges</h1>
  <div dir={page === "search-edges-within" ? "rtl" : undefined}>
    <div class={page === "search-edges-within" ? "left-to-right" : undefined}>
      <GraphSearch
        {nodes}
        {edges}
        onchoose={({ id }: GraphNode) => events.push(`chose ${id}`)}
        onchooseedge={({ source, target }: GraphEdge) =>
          events.push(`chose edge ${source} ${target}`)}
      />
    </div>
  </div>
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
