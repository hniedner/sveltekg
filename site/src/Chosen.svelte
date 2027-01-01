<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The page about lines that are chosen, pointed at and clicked, synthetic data. ?case=chosen, with &size= for other nodes. The nodes stand at the
  // corners of a rectangle, each in a colour of its own, so that the specs know where each line runs.
  const PLACES: Record<string, { x: number; y: number; color: string }> = {
    a: { x: 0, y: 300, color: "#d00000" },
    b: { x: 400, y: 300, color: "#0000d0" },
    c: { x: 0, y: 0, color: "#00a000" },
    d: { x: 400, y: 0, color: "#d000d0" },
  };
  const nodes: GraphNode[] = Object.keys(PLACES).map((id) => ({
    id,
    label: id.toUpperCase(),
  }));
  // The last two differ in their id alone
  const edges: (GraphEdge & { id: string })[] = [
    { id: "binds", source: "a", target: "b", label: "binds" },
    { id: "drives", source: "c", target: "d", label: "drives" },
    { id: "first", source: "a", target: "c", label: "holds" },
    { id: "second", source: "a", target: "c", label: "holds" },
  ];
  const layout = () => new Map(Object.entries(PLACES));
  const graphStyle = {
    node: {
      size: Number(new URLSearchParams(location.search).get("size") ?? 20),
    },
    edge: { color: "#999999", width: 4 },
  };
  const nodeStyle = ({ id }: GraphNode) => ({ color: PLACES[id].color });

  let selectedEdges = $state.raw<string[]>([]);
  let pointedEdge = $state<string>();
  const clicked = $state<string[]>([]);
  const lines = $state<string[]>([]);
  const points = $state<string[]>([]);

  const idOf = (edge: GraphEdge) => (edge as GraphEdge & { id: string }).id;
  // As an object: the package's types come to know these with the code that serves them
  const ofLines = $derived({
    selectedEdges,
    pointedEdge,
    onedgeclick: (edge: GraphEdge) => clicked.push(idOf(edge)),
    onedgepoint: (edge: GraphEdge | undefined) =>
      lines.push(edge ? idOf(edge) : "none"),
  } as object);

  const buttons: [string, () => void][] = [
    ["Choose binds", () => (selectedEdges = ["binds"])],
    ["Choose nothing", () => (selectedEdges = [])],
    ["Point at drives", () => (pointedEdge = "drives")],
  ];
  const told: [string, string[]][] = [
    ["Clicks", clicked],
    ["Lines pointed at", lines],
    ["Nodes pointed at", points],
  ];
</script>

<main>
  <h1>SvelteKG test site: chosen lines</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <GraphView
    {nodes}
    {edges}
    label="Chosen"
    {layout}
    {graphStyle}
    {nodeStyle}
    onnodepoint={(node: GraphNode | undefined) =>
      points.push(node?.id ?? "none")}
    onnodeclick={(node: GraphNode) => clicked.push(node.id)}
    onbackgroundclick={() => clicked.push("background")}
    onbackgroundcontextmenu={() => clicked.push("menu of the background")}
    {...ofLines}
  />
  {#each told as [name, all] (name)}
    <ul aria-label={name}>
      {#each all as one, index (index)}
        <li>{one}</li>
      {/each}
    </ul>
  {/each}
</main>
