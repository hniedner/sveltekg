<script lang="ts">
  import {
    GraphView,
    type EdgeStyle,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type LayoutFunction,
    type NodeStyle,
  } from "@coding_doc/sveltekg";

  // The pages about styles, synthetic data. ?case=style-… chooses one.
  interface Props {
    page: string;
  }
  const { page }: Props = $props();

  const heart: GraphNode = { id: "heart", label: "", type: "organ" };
  const organ: GraphNode = { id: "organ", label: "", type: "organ" };
  const link: GraphEdge = { source: "heart", target: "organ", type: "is_a" };

  const red = "#d00000";
  const blue = "#0000d0";
  const green = "#00a000";
  // The same red, as a colour may be written too
  const redInCapitals = "RGB(208, 0, 0)";

  const nodeLook: Partial<NodeStyle> = {
    shape: "square",
    color: red,
    size: 40,
    borderColor: green,
    borderWidth: 10,
  };
  const otherNodeLook: Partial<NodeStyle> = {
    shape: "circle",
    color: blue,
    size: 20,
    borderColor: blue,
    borderWidth: 2,
  };
  const edgeLook: Partial<EdgeStyle> = { color: red, width: 12 };
  const otherEdgeLook: Partial<EdgeStyle> = { color: blue, width: 4 };

  interface Case {
    edges?: GraphEdge[];
    nodes: GraphNode[];
    graphStyle?: GraphStyle;
    nodeStyle?: () => Partial<NodeStyle>;
    edgeStyle?: () => Partial<EdgeStyle>;
  }
  const one = { nodes: [heart] };
  const two = { nodes: [heart, organ], edges: [link] };
  // Each source over the ones below it, which say otherwise
  const cases: Record<string, Case> = {
    "node-graph": { ...one, graphStyle: { node: nodeLook } },
    "node-type": {
      ...one,
      graphStyle: { node: otherNodeLook, nodeTypes: { organ: nodeLook } },
    },
    "node-callback": {
      ...one,
      graphStyle: { nodeTypes: { organ: otherNodeLook } },
      nodeStyle: () => ({ ...nodeLook, color: redInCapitals }),
    },
    "edge-graph": { ...two, graphStyle: { edge: edgeLook } },
    "edge-type": {
      ...two,
      graphStyle: { edge: otherEdgeLook, edgeTypes: { is_a: edgeLook } },
    },
    "edge-callback": {
      ...two,
      graphStyle: { edgeTypes: { is_a: otherEdgeLook } },
      edgeStyle: () => ({ ...edgeLook, color: redInCapitals }),
    },
    "edge-curved": {
      ...two,
      graphStyle: { edge: { ...edgeLook, curved: true } },
    },
    "edge-parallel": {
      ...two,
      edges: [link, { ...link, type: "part_of" }],
      graphStyle: { edge: { color: red, width: 4 } },
    },
    "edge-parallel-curved": {
      ...two,
      edges: [link, { ...link, type: "part_of" }],
      graphStyle: { edge: { color: red, width: 4, curved: true } },
    },
    "label-colour": {
      nodes: [{ id: "heart", label: "MMMMMMMM" }],
    },
  };
  // Two nodes are far apart, left and right: a layout of the application's own fills the view
  const apart: LayoutFunction = () =>
    new Map([
      ["heart", { x: 0, y: 0 }],
      ["organ", { x: 1, y: 0 }],
    ]);
  const shape = $derived(page.replace("style-shape-", ""));
  const shown = $derived<Case>(
    cases[page.replace("style-", "")] ?? {
      ...one,
      graphStyle: {
        node: { shape: shape as NodeStyle["shape"], color: red, size: 40 },
      },
    },
  );
</script>

<main>
  <h1>SvelteKG test site: styles</h1>
  <!-- Narrow for the two curved edges, which would leave a wide drawing at the top -->
  <div class={["red-labels", { phone: page === "style-edge-parallel-curved" }]}>
    <GraphView
      nodes={shown.nodes}
      edges={shown.edges ?? []}
      layout={shown.edges ? apart : "auto"}
      label="Styles"
      controls={false}
      graphStyle={shown.graphStyle}
      nodeStyle={shown.nodeStyle}
      edgeStyle={shown.edgeStyle}
    />
  </div>
</main>
