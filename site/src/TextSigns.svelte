<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The pages about the signs in the graph as text, synthetic data. ?case=text-signs: Bee eats a node before it, itself
  // and a node after it, and the order of the nodes can be turned round. text-signs-long: a hub with neighbours whose
  // names have many lengths, some longer than a narrow line. text-signs-chosen: the same with short names, every edge
  // chosen and no click on an edge, so that words say it. text-signs-chosen-long: that with the long names too.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const chosen = page.startsWith("text-signs-chosen");
  const many = page !== "text-signs";

  const few: GraphNode[] = ["Ash", "Bee", "Cat"].map((name) => ({
    id: name,
    label: name,
  }));
  const names = Array.from({ length: 24 }, (_, i) =>
    "abcdefghijklmn".slice(0, 1 + ((i * 5) % 14)),
  );
  if (page !== "text-signs-chosen")
    names.push(
      "a long name of many words that does not fit on one line of a phone",
      "onelongwordwithoutanyplacetobreakitwhichisfarwiderthanthescreenofaphone",
    );
  const hub: GraphNode[] = [
    { id: "hub", label: "Hub" },
    ...names.map((label, i) => ({ id: `n${i}`, label })),
  ];
  const edges: (GraphEdge & { id: string })[] = (
    many
      ? hub.slice(1).map(({ id }) => ["hub", id])
      : ["Ash", "Bee", "Cat"].map((to) => ["Bee", to])
  ).map(([source, target]) => ({
    id: `${source}-${target}`,
    source,
    target,
    type: "eats",
  }));

  let nodes = $state.raw(many ? hub : few);
  let selectedEdges = $state.raw(chosen ? edges.map(({ id }) => id) : []);
</script>

<main>
  <h1>SvelteKG test site: signs in the graph as text</h1>
  <button type="button" onclick={() => (nodes = nodes.toReversed())}>
    Turn the order
  </button>
  <GraphView
    {nodes}
    {edges}
    label="Signs"
    layout="grid"
    {selectedEdges}
    onnodeclick={() => undefined}
    onedgeclick={chosen
      ? undefined
      : (edge: GraphEdge) => (selectedEdges = [edge.id!])}
  />
</main>
