<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphLegend,
    GraphMinimap,
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type PictureOptions,
  } from "@coding_doc/sveltekg";

  // The page about the colour scheme, synthetic data: a graph of some size with a node selected, its legend and its map.
  // ?case=scheme gives the graph no style, so that what it looks like is the package's; ?case=scheme-types gives each
  // type a colour that stands out from white and from near black, and ?case=scheme-pairs one for a light and one for a dark ground. From the address, before there is a graph, the root
  // element can be given a color-scheme (&scheme=) and the two tokens of the drawing (&drawing=, &label=).
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const query = new URLSearchParams(location.search);
  for (const [name, property] of [
    ["scheme", "color-scheme"],
    ["drawing", "--skg-drawing"],
    ["label", "--skg-label"],
  ]) {
    const value = query.get(name);
    if (value) document.documentElement.style.setProperty(property, value);
  }

  const COUNT = 60;
  const nodeTypes = ["concept", "process", "agent", "place", "record"];
  const edgeTypes = ["is_a", "part_of", "uses"];
  const typeLabels = {
    node: {
      concept: "Concept",
      process: "Process",
      agent: "Agent",
      place: "Place",
      record: "Record",
    },
    edge: { is_a: "is a", part_of: "part of", uses: "uses" },
  };
  const typeOf = (index: number) => nodeTypes[index % nodeTypes.length];
  const nodes: GraphNode[] = Array.from({ length: COUNT }, (_, i) => ({
    id: `n${i}`,
    label: `${typeLabels.node[typeOf(i) as "concept"]} ${i}`,
    type: typeOf(i),
  }));
  // A tree with three children at most, and a few ways across it
  const edge = (from: number, to: number, kind: number): GraphEdge => ({
    source: `n${from}`,
    target: `n${to}`,
    type: edgeTypes[kind % edgeTypes.length],
  });
  const edges: GraphEdge[] = [
    ...nodes.slice(1).map((_, i) => edge(i + 1, Math.floor(i / 3), i)),
    ...[7, 19, 31, 43].map((from, i) => edge(from, from + 11, i + 2)),
  ];

  const pair = (light: string, dark: string) => ({ color: { light, dark } });
  const STYLES: Record<string, GraphStyle> = {
    "scheme-pairs": {
      nodeTypes: {
        concept: pair("#0f766e", "#93c5fd"),
        process: pair("#9a3412", "#fdba74"),
        agent: pair("#166534", "#86efac"),
        place: pair("#7e22ce", "#d8b4fe"),
        record: pair("#9d174d", "#f9a8d4"),
      },
      edgeTypes: { is_a: pair("#374151", "#e5e7eb") },
    },
    "scheme-types": {
      nodeTypes: {
        concept: { color: "#2563eb" },
        process: { color: "#c2410c" },
        agent: { color: "#15803d" },
        place: { color: "#a855f7" },
        record: { color: "#db2777" },
      },
    },
  };
  const graphStyle: GraphStyle | undefined = STYLES[page];

  interface Picturing {
    flyTo(id: string): void;
    zoomIn(): void;
    toPng(options?: PictureOptions): Promise<Blob>;
  }
  let graph = $state<Picturing>();
  onMount(() => void Object.assign(window, { graph }));
</script>

<div class="at-corner">
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Scheme"
    layout="force"
    selected={["n4"]}
    {graphStyle}
  >
    <GraphMinimap />
  </GraphView>
</div>
<main>
  <h1>SvelteKG test site: the colour scheme</h1>
  <GraphLegend {graphStyle} {nodeTypes} {edgeTypes} {typeLabels} />
</main>
