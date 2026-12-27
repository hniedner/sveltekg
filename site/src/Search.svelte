<script lang="ts">
  import { untrack } from "svelte";
  import { GraphSearch, GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // The page with a search and the graph it is for, synthetic data. Three nodes have colours of their own, by which the
  // browser specs find them. The application selects the chosen node and flies to it. The search stands in a form, and
  // the page lists what was chosen and what was sent. ?case=search-many has 5,000 nodes and no graph, and in search-bar
  // the form is a row, as a toolbar is. The search-switches cases are the same with the switches, -many and -bar too.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const page = untrack(() => props.page);
  const many = page.endsWith("-many");
  const switches = page.startsWith("search-switches");

  const COLOURS: Record<string, string> = {
    aorta: "#d00000",
    arch: "#0000d0",
    valve: "#00a000",
  };
  const nodes: GraphNode[] = many
    ? Array.from({ length: 5000 }, (_, index) => ({
        id: `n${index}`,
        label: `Node ${index}`,
      }))
    : [
        { id: "aorta", label: "Aorta" },
        { id: "arch", label: "Aortic arch" },
        { id: "valve", label: "Aortic valve" },
        { id: "colon", label: "Colon" },
        { id: "pylorus", label: "Pylorus" },
        {
          id: "bronchus",
          label:
            "Bronchus-associated lymphatic tissue with its germinal centres and follicles of the wall",
        },
      ];

  let selected = $state.raw<string[]>([]);
  let graph = $state<{ flyTo(id: string): void }>();
  const events = $state<string[]>([]);

  function onchoose({ id }: GraphNode) {
    events.push(`chose ${id}`);
    selected = [id];
    graph?.flyTo(id);
  }
  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    events.push("form sent");
  }
</script>

<main>
  <h1>SvelteKG test site: search</h1>
  <form class={{ bar: page.endsWith("-bar") }} {onsubmit}>
    <GraphSearch {nodes} {onchoose} {switches} />
    <button>Send</button>
  </form>
  {#if !many}
    <GraphView
      bind:this={graph}
      {nodes}
      edges={[]}
      label="Found"
      layout="grid"
      {selected}
      graphStyle={{ node: { size: 15, color: "#999999" } }}
      nodeStyle={({ id }: GraphNode) =>
        COLOURS[id] ? { color: COLOURS[id] } : undefined}
    />
  {/if}
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
