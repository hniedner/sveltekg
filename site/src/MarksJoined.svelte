<script lang="ts">
  import {
    GraphView,
    type GraphLayout,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // Lines of a struck kind that come together before they end at one node, synthetic data. ?case=marks-joined. Each node
  // at their other end has a colour of its own.
  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: "#00a0a0",
  };
  const layout = new URLSearchParams(location.search).get(
    "layout",
  ) as GraphLayout;
  const outer = Object.keys(COLOURS);
  const nodes = ["top", ...outer].map((id) => ({ id, label: "" }));
  const edges = outer.map((id) => ({
    ...{ source: id, target: "top", type: "excludes" },
  }));
  let hasMarks = $state(false);
  const graphStyle = $derived({
    node: { size: 8 },
    edgeTypes: {
      excludes: {
        color: "#808080",
        mark: hasMarks ? ("struck" as const) : undefined,
      },
    },
  });
  const nodeStyle = ({ id }: GraphNode) => ({
    color: COLOURS[id] ?? "#000000",
  });
</script>

<main>
  <h1>SvelteKG test site: marks of lines that come together</h1>
  <button type="button" onclick={() => (hasMarks = true)}>Marks</button>
  <GraphView
    {nodes}
    {edges}
    label="Joined"
    controls={false}
    {layout}
    {graphStyle}
    {nodeStyle}
  />
</main>
