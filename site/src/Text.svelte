<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type NodeClick,
  } from "@coding_doc/sveltekg";

  // The pages about the graph as text, synthetic data. ?case=text: a heart whose chest is forty entries further down, so
  // that it is out of view; the application selects the node that is clicked and lists what it heard. text-plain does
  // not listen to clicks and passes no selection. text-two has two graphs with the same ids, which are odd ones.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const plain = page === "text-plain";
  const two = page === "text-two";

  const far: GraphNode[] = [
    { id: "heart", label: "Heart" },
    { id: "organ", label: "Organ" },
    ...Array.from({ length: 40 }, (_, i) => ({
      id: `n${i}`,
      label: `Node ${i}`,
    })),
    { id: "chest", label: "Chest" },
  ];
  const farEdges: GraphEdge[] = [
    { source: "heart", target: "organ", type: "is_a" },
    { source: "heart", target: "chest", type: "part_of" },
  ];
  const odd: GraphNode[] = [
    { id: "hub", label: "Hub" },
    { id: "__proto__", label: "Proto" },
    { id: "a b", label: "Spaced" },
    { id: "", label: "Empty" },
    { id: "1", label: "One" },
  ];
  const oddEdges: GraphEdge[] = odd
    .slice(1)
    .map(({ id }) => ({ source: "hub", target: id, type: "is_a" }));

  const graphs = two
    ? ["First", "Second"].map((label) => ({
        label,
        nodes: odd,
        edges: oddEdges,
      }))
    : [{ label: "Text", nodes: far, edges: farEdges }];

  let selected = $state.raw<string[]>([]);
  const events = $state<string[]>([]);

  function onnodeclick(node: GraphNode, { additive }: NodeClick): void {
    const own = [...far, ...odd].includes(node) ? "" : " (a copy)";
    events.push(`click ${node.label}${additive ? " additive" : ""}${own}`);
    selected = additive ? [...selected, node.id] : [node.id];
  }
</script>

<main>
  <h1>SvelteKG test site: graph as text</h1>
  {#each graphs as { label, nodes, edges } (label)}
    <GraphView
      {nodes}
      {edges}
      {label}
      layout="grid"
      selected={plain ? undefined : selected}
      onnodeclick={plain ? undefined : onnodeclick}
    />
  {/each}
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
