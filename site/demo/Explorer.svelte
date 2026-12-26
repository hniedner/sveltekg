<script lang="ts">
  import {
    GraphLayoutChooser,
    GraphLegend,
    GraphMenu,
    GraphMinimap,
    GraphSearch,
    GraphView,
    type GraphEdge,
    type GraphLayout,
    type GraphLegendEntry,
    type GraphNode,
    type MenuPoint,
    type ResolvedLayout,
  } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltekg/styles.css";
  import { graphStyle } from "./look.ts";

  const { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();

  let graph = $state<{ fitNodes(ids: string[]): void; fit(): void }>();
  let layout = $state<GraphLayout>("radial");
  let resolved = $state<ResolvedLayout>();
  let labels = $state<"plain" | "pills">("plain");
  let selected = $state<string[]>([]);
  let spotlight = $state<string>();
  let hidden = $state<{ node: string[]; edge: string[] }>({
    node: [],
    edge: [],
  });
  let menu = $state.raw<{ node: GraphNode; at: MenuPoint }>();

  const isShown = ({ type = "" }: GraphNode) => !hidden.node.includes(type);
  const isEdgeShown = ({ type = "" }: GraphEdge) => !hidden.edge.includes(type);

  function select({ id }: GraphNode): void {
    selected = [id];
  }

  // The node with all that it is joined to
  function show({ id }: GraphNode): void {
    selected = [id];
    spotlight = id;
    graph?.fitNodes([
      id,
      ...edges.flatMap(({ source, target }) =>
        source === id ? [target] : target === id ? [source] : [],
      ),
    ]);
  }

  function showAll(): void {
    spotlight = undefined;
    graph?.fit();
  }

  function toggle({ kind, type }: GraphLegendEntry): void {
    const types = hidden[kind];
    hidden[kind] = types.includes(type)
      ? types.filter((one) => one !== type)
      : [...types, type];
  }
</script>

<div class="bar">
  <GraphSearch nodes={nodes.filter(isShown)} onchoose={show} />
  <GraphLayoutChooser
    layouts={["auto", "radial", "hierarchy", "force", "concentric", "grid"]}
    {layout}
    {resolved}
    onchoose={(chosen) => (layout = chosen)}
  />
  <label>
    <input
      type="checkbox"
      checked={labels === "pills"}
      onchange={() => (labels = labels === "pills" ? "plain" : "pills")}
    />
    Names on pills
  </label>
  <button type="button" disabled={!spotlight} onclick={showAll}>
    Show all again
  </button>
</div>

<GraphView
  bind:this={graph}
  label="The human body"
  {nodes}
  {edges}
  {graphStyle}
  {layout}
  layoutOptions={{ hierarchyTypes: ["part of"], center: ["Body"] }}
  {labels}
  {selected}
  {spotlight}
  showNode={isShown}
  showEdge={isEdgeShown}
  gestures="shared"
  onlayout={(now) => (resolved = now)}
  onnodeclick={select}
  onnodedblclick={show}
  onnodecontextmenu={(node, at) => (menu = { node, at })}
>
  <GraphMinimap />
</GraphView>

<GraphLegend {graphStyle} {hidden} ontoggle={toggle} />

<GraphMenu
  at={menu?.at}
  label={menu?.node.label ?? ""}
  items={[
    { label: "Show what it is joined to", onselect: () => show(menu!.node) },
    { label: "Show all again", onselect: showAll, disabled: !spotlight },
  ]}
  onclose={() => (menu = menu && { ...menu, at: undefined! })}
/>
