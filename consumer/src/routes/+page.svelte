<script lang="ts">
  import {
    findNodes,
    GraphLayoutChooser,
    GraphLegend,
    GraphMenu,
    GraphMinimap,
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
    type MenuPoint,
  } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltekg/styles.css";

  interface Concept extends GraphNode {
    code: string;
  }
  const nodes: Concept[] = [
    { id: "heart", label: "Heart", type: "organ", code: "H1" },
    { id: "valve", label: "Heart valve", type: "part", code: "H2" },
    { id: "chest", label: "Chest", type: "region", code: "C1" },
  ];
  const edges: GraphEdge[] = [
    { source: "valve", target: "heart", type: "part_of" },
    { source: "heart", target: "chest", type: "located_in" },
  ];

  let graph = $state<GraphView<Concept, GraphEdge>>();
  let layout = $state<GraphLayout>("hierarchy");
  let chosen = $state<Concept>();
  let count = $state(0);
  let at = $state<MenuPoint>();
  const { matches: found } = findNodes(nodes, "valve", 5);

  function choose(node: Concept): void {
    chosen = node;
    graph?.flyTo(node.id);
  }
  function showAll(): void {
    count += 1;
    graph?.fit();
  }
</script>

<h1>Consumer</h1>
<GraphSearch {nodes} onchoose={choose} />
<GraphLayoutChooser
  layouts={["auto", "hierarchy", "force"]}
  {layout}
  onchoose={(chosen) => (layout = chosen)}
/>
<GraphView
  bind:this={graph}
  {nodes}
  {edges}
  {layout}
  label="Anatomy"
  selected={chosen ? [chosen.id] : []}
  onnodeclick={choose}
  onbackgroundcontextmenu={(point) => (at = point)}
  onnodecontextmenu={(_, point) => (at = point)}
>
  <GraphMinimap />
</GraphView>
<GraphMenu
  {at}
  label="Actions"
  items={[{ label: "Show all", onselect: showAll }]}
  onclose={() => (at = undefined)}
/>
<GraphLegend nodeTypes={["organ", "part", "region"]} />
<p>Chosen: {chosen?.code ?? "none"}</p>
<p>Shown whole: {count}</p>
<p>Found: {found.map(({ label }) => label).join(", ")}</p>
