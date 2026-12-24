<script lang="ts">
  import { untrack } from "svelte";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // The pages about what becomes of the focus when what holds it goes, synthetic data. A click on a node, by its name in
  // the text or on the button over the drawing, takes it from the graph. ?case=focus-empty: all nodes go;
  // focus-hide: all are hidden
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  let nodes = $state.raw<GraphNode[]>([
    { id: "heart", label: "Heart" },
    { id: "lung", label: "Lung" },
    { id: "chest", label: "Chest" },
  ]);
  let hidden = $state(false);

  function onnodeclick(clicked: GraphNode): void {
    if (page === "focus-empty") nodes = [];
    else if (page === "focus-hide") hidden = true;
    else nodes = nodes.filter(({ id }) => id !== clicked.id);
  }
</script>

<main>
  <h1>SvelteKG test site: focus</h1>
  <GraphView
    {nodes}
    edges={[]}
    label="Focus"
    layout="grid"
    selected={["heart"]}
    showNode={() => !hidden}
    {onnodeclick}
  />
</main>
