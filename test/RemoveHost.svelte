<script lang="ts">
  import {
    GraphMenu,
    GraphView,
    type GraphNode,
    type GraphViewProps,
    type MenuPoint,
  } from "../src/lib/index.ts";

  // An application whose menu for a node takes the node from the graph. Its names in the text are buttons if `clicks`, and
  // `change` is what comes to the graph by itself
  const {
    clicks = false,
    change = {},
  }: { clicks?: boolean; change?: Partial<GraphViewProps<GraphNode>> } =
    $props();

  let nodes = $state.raw([
    { id: "a", label: "Heart" },
    { id: "b", label: "Organ" },
    { id: "c", label: "Chest" },
  ]);
  let at = $state.raw<MenuPoint>();
  let chosen = $state.raw<GraphNode>();
</script>

<GraphView
  {nodes}
  edges={[]}
  label="Anatomy"
  onnodeclick={clicks ? () => {} : undefined}
  onnodecontextmenu={(node: GraphNode, point: MenuPoint) => {
    chosen = node;
    at = point;
  }}
  {...change}
/>
<GraphMenu
  {at}
  label="Node"
  items={[
    {
      label: "Remove",
      onselect: () => (nodes = nodes.filter((node) => node !== chosen)),
    },
  ]}
  onclose={() => (at = undefined)}
/>
