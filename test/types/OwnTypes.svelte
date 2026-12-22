<!-- An application with node and edge types of its own. It is never run: svelte-check proves by it that they fit, under
     this repository's strict options. -->
<script lang="ts">
  import {
    findNodes,
    GraphLegend,
    GraphSearch,
    GraphView,
    type DataIssue,
    type GraphEdge,
    type GraphNode,
    type NodeClick,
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

  // Those of the package go on as before, and are what is meant where nothing is said
  const plain: GraphNode[] = [{ id: "a", label: "Heart", data: { any: 1 } }];
  const plainEdges: GraphEdge[] = [];
  const clicked = (node: GraphNode) => node.label;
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
/>
<GraphView
  nodes={plain}
  edges={plainEdges}
  label="The package's types"
  onnodeclick={clicked}
  onnodedblclick={clicked}
/>
