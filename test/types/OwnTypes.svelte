<!-- An application with node and edge types of its own. It is never run: svelte-check proves by it that they fit, under
     this repository's strict options. -->
<script lang="ts">
  import {
    findNodes,
    GraphLayoutChooser,
    GraphLegend,
    GraphSearch,
    GraphView,
    type DataIssue,
    type GraphEdge,
    type GraphLayout,
    type GraphNode,
    type LayoutFunction,
    type NodeClick,
    type Place,
    type ResolvedLayout,
  } from "../../src/lib/index.ts";

  // An interface has no index signature, which a type alias would have
  interface Term {
    code: string;
    synonyms: string[];
  }
  interface TermNode extends GraphNode {
    data: Term;
  }
  // Without `extends`, and with fields beside those of the package
  interface Relation {
    source: string;
    target: string;
    type: "is_a" | "part_of";
    evidence: number;
  }

  const nodes: TermNode[] = [
    { id: "a", label: "Heart", data: { code: "H", synonyms: ["Cor"] } },
  ];
  const edges: Relation[] = [
    { source: "a", target: "a", type: "is_a", evidence: 1 },
  ];

  let chosen = $state<TermNode>();
  const choose = (node: TermNode, { additive }: NodeClick) => {
    if (!additive) chosen = node;
  };
  const hear = (issue: DataIssue<TermNode, Relation>) =>
    issue.kind === "dangling-edge" ? issue.edge.evidence : issue.kind;
  const codes: string[] = findNodes(nodes, "h").matches.map(
    ({ data }) => data.code,
  );

  // Layouts of its own: they read the application's fields, and answer at once or later
  const byCode: LayoutFunction<TermNode, Relation> = (
    { nodes, edges },
    { direction },
  ) => {
    const evidence = edges.reduce((sum, edge) => sum + edge.evidence, 0);
    const placeOf = ({ data }: TermNode): Place => ({
      x: data.code.length * evidence,
      y: direction === "TB" ? -data.synonyms.length : 0,
    });
    return new Map(nodes.map((node) => [node.id, placeOf(node)]));
  };
  const later: LayoutFunction<TermNode, Relation> = (data, options) =>
    Promise.resolve(byCode(data, options));
  // One that knows the package's types only fits any graph
  const general: LayoutFunction = ({ nodes }) =>
    new Map(nodes.map(({ id }, x) => [id, { x, y: 0 }]));
  let layout = $state.raw<GraphLayout | LayoutFunction<TermNode, Relation>>(
    "auto",
  );
  let resolved = $state<ResolvedLayout>();

  // Those of the package go on as before, and are what is meant where nothing is said
  const plain: GraphNode[] = [{ id: "a", label: "Heart", data: { any: 1 } }];
  const plainEdges: GraphEdge[] = [];
  let view = $state<GraphView>();
  let ownView = $state<GraphView<TermNode, Relation>>();
  const clicked = (node: GraphNode) => node.label;

  // For a context menu: the application's own types again, and a place in the window
  const menus = {
    onnodecontextmenu: (
      { data }: TermNode,
      { x, y }: { x: number; y: number },
    ) => [data.code, x + y],
    onedgecontextmenu: ({ evidence }: Relation, at: { x: number }) =>
      evidence + at.x,
    onbackgroundcontextmenu: ({ y }: { y: number }) => y,
  };
</script>

<p>{chosen?.data.synonyms.join()} {codes.join()}</p>
<GraphSearch {nodes} onchoose={(node) => (chosen = node)} />
<GraphSearch {nodes} onchoose={(node: TermNode) => (chosen = node)} />
<GraphLegend nodeTypes={["organ"]} />
<GraphView
  {nodes}
  {edges}
  label="Own types"
  onnodeclick={choose}
  onnodedblclick={(node) => node.data.code}
  ondataissue={hear}
  nodeStyle={({ data }) => (data.code === "H" ? { size: 12 } : undefined)}
  edgeStyle={({ evidence }) => ({ width: evidence })}
  showNode={({ data }: TermNode) => data.synonyms.length > 0}
  showEdge={({ type }: Relation) => type === "is_a"}
  {...menus}
/>
<!-- The types come from the data alone -->
<GraphView
  bind:this={ownView}
  {nodes}
  {edges}
  label="Inferred"
  onnodeclick={(node) => (chosen = node)}
  showEdge={({ evidence }) => evidence > 0}
/>
<GraphView {nodes} {edges} label="A name or a function" {layout} />
<GraphView
  {nodes}
  {edges}
  label="A function that is written in place"
  layout={({ nodes, edges }) => byCode({ nodes, edges }, {})}
  onlayout={(now) => {
    // Undefined is among what it hears
    const heard: undefined extends typeof now ? typeof now : never = now;
    resolved = heard;
  }}
/>
<GraphLayoutChooser
  layouts={["auto", "force"]}
  layout="auto"
  {resolved}
  onchoose={() => [byCode, later, general].forEach((one) => (layout = one))}
/>
<button onclick={() => [view, ownView].forEach((one) => one?.fit())}>
  Fit
</button>
<GraphView
  bind:this={view}
  nodes={plain}
  edges={plainEdges}
  label="The package's types"
  onnodeclick={clicked}
  onnodedblclick={clicked}
/>
