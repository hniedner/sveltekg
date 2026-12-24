<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The pages about the node that is pointed at and about fitting some nodes, synthetic data. ?case=point-… chooses one.
  // Each node has a colour of its own, by which the browser specs find it.
  interface Props {
    page: string;
  }
  const { page }: Props = $props();

  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: "#00a0a0",
    f: "#806040",
  };
  const nodes: GraphNode[] = Object.keys(COLOURS).map((id) => ({
    id,
    label: `The node ${id}`,
  }));
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
  });
  const edges = [link("a", "b"), link("b", "c"), link("c", "f")];
  const graphStyle = {
    node: { size: 20 },
    edge: { color: "#999999", width: 2 },
  };
  const nodeStyle = ({ id }: GraphNode) => ({ color: COLOURS[id] });

  let shown = $state.raw(Object.keys(COLOURS));
  const showNode = ({ id }: GraphNode) => shown.includes(id);
  let layout = $state<"grid" | "force">("grid");
  let selected = $state.raw<string[]>([]);
  let spotlight = $state<string>();
  let pointedNode = $state<string>();
  let narrow = $state(false);
  const told = $state<string[]>([]);
  let graph = $state<{
    fit(): void;
    flyTo(id: string): void;
    fitNodes(ids: readonly string[]): void;
  }>();

  // As an application with one variable for both views, or with all of its state on it
  function onnodepoint(node: GraphNode | undefined) {
    const id = node?.id;
    told.push(id ?? "none");
    if (page !== "point-all") return;
    selected = id === undefined ? [] : [id];
    spotlight = pointedNode = id;
  }

  const buttons: [string, () => void][] = [
    ["Point at c", () => (pointedNode = "c")],
    ["Point at nothing", () => (pointedNode = undefined)],
    ["Hide a", () => (shown = shown.filter((id) => id !== "a"))],
    ["Show all", () => (shown = Object.keys(COLOURS))],
    ["Fly to a", () => graph?.flyTo("a")],
    ["Show it whole", () => graph?.fit()],
    ["Fit a and b", () => graph?.fitNodes(["a", "b"])],
    ["Fit all", () => graph?.fitNodes(Object.keys(COLOURS))],
    [
      "Show b and c alone, and fit them",
      () => {
        shown = ["b", "c"];
        graph?.fitNodes(["a", "b", "c"]);
      },
    ],
    [
      "Settle, and fit a and b",
      () => {
        layout = "force";
        graph?.fitNodes(["a", "b"]);
      },
    ],
    ["Narrow", () => (narrow = true)],
  ];
</script>

<main>
  <h1>SvelteKG test site: pointing and fitting</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <div class={["orange-labels", narrow && "narrow-graph"]}>
    <GraphView
      bind:this={graph}
      {nodes}
      {edges}
      label="Pointing"
      {layout}
      {graphStyle}
      {nodeStyle}
      {selected}
      {spotlight}
      {pointedNode}
      gestures={page === "point-shared" ? "shared" : "drawing"}
      {showNode}
      {onnodepoint}
    />
  </div>
  <ul aria-label="Told">
    {#each told as id, index (index)}
      <li>{id}</li>
    {/each}
  </ul>
</main>
