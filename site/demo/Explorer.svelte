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

  interface Props {
    label: string;
    nodes: GraphNode[];
    edges: GraphEdge[];
  }
  const { label, nodes, edges }: Props = $props();

  let graph = $state<{ fitNodes(ids: string[]): void; fit(): void }>();
  let layout = $state<GraphLayout>("radial");
  let resolved = $state<ResolvedLayout>();
  let labels = $state<"plain" | "pills">("plain");
  let selected = $state<string[]>([]);
  let spotlight = $state<string>();
  const hidden = $state<{ node: string[]; edge: string[] }>({
    node: [],
    edge: [],
  });
  let at = $state.raw<MenuPoint>();

  // Kept while the menu closes, for what was chosen in it
  let about = $state.raw<GraphNode>();

  // Those of the styled types that these data have
  const typesIn = (all: (GraphNode | GraphEdge)[], styled = {}) =>
    Object.keys(styled).filter((type) => all.some((one) => one.type === type));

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
      ...edges
        .filter(isEdgeShown)
        .filter(({ source, target }) => source === id || target === id)
        .flatMap(({ source, target }) => [source, target]),
    ]);
  }

  // A line: what its first end is joined to, with both ends marked
  function showLine({ source, target }: GraphEdge): void {
    show(nodes.find(({ id }) => id === source)!);
    selected = [source, target];
  }

  function openMenu(node: GraphNode, point: MenuPoint): void {
    about = node;
    at = point;
  }

  function showAll(): void {
    if (!spotlight) return;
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
  <GraphSearch
    nodes={nodes.filter(isShown)}
    edges={edges.filter(isEdgeShown)}
    onchoose={show}
    onchooseedge={showLine}
  />
  <GraphLayoutChooser
    layouts={["auto", "radial", "hierarchy", "force", "concentric", "grid"]}
    {layout}
    {resolved}
    onchoose={(chosen: GraphLayout) => (layout = chosen)}
  />
  <label>
    <input
      type="checkbox"
      checked={labels === "pills"}
      onchange={() => (labels = labels === "pills" ? "plain" : "pills")}
    />
    Names on pills
  </label>
  <button type="button" aria-disabled={!spotlight} onclick={showAll}>
    Show all
  </button>
</div>

<GraphView
  bind:this={graph}
  {label}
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
  onlayout={(now: ResolvedLayout | undefined) => (resolved = now)}
  onnodeclick={select}
  onnodedblclick={show}
  onnodecontextmenu={openMenu}
>
  <GraphMinimap />
</GraphView>

<GraphLegend
  {graphStyle}
  nodeTypes={typesIn(nodes, graphStyle.nodeTypes)}
  edgeTypes={typesIn(edges, graphStyle.edgeTypes)}
  {hidden}
  ontoggle={toggle}
/>

<GraphMenu
  {at}
  label={about?.label ?? ""}
  items={[
    {
      label: "Show what it is joined to",
      onselect: () => about && show(about),
    },
    { label: "Show all", onselect: showAll, disabled: !spotlight },
  ]}
  onclose={() => (at = undefined)}
/>
