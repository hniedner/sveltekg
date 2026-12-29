<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // One node with forty neighbours and two parents, synthetic data. The spec gives the element around the graph its letters
  // and the drawing its height, and counts the names that are written
  const nodes: GraphNode[] = [{ id: "middle", label: "Middle" }];
  const edges: GraphEdge[] = [];
  for (let i = 0; i < 42; i += 1) {
    const id = `n${i}`;
    const isParent = i > 39;
    nodes.push({ id, label: isParent ? `Parent ${i}` : `Neighbour ${i}` });
    edges.push(
      isParent
        ? { source: "middle", target: id }
        : { source: id, target: "middle" },
    );
  }
</script>

<main>
  <h1>SvelteKG test site: room for names</h1>
  <GraphView
    {nodes}
    {edges}
    label="Room"
    layout="radial"
    layoutOptions={{ center: ["middle"] }}
    controls={false}
  />
</main>
