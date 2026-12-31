<!-- An application with node and edge types of its own. It is never run: svelte-check proves by it that they fit, under
     this repository's strict options. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import {
    findNodes,
    GraphLayoutChooser,
    GraphLegend,
    GraphMenu,
    GraphSearch,
    GraphView,
    type DataIssue,
    type FoundNodes,
    type GraphEdge,
    type GraphLayout,
    type GraphLayoutChooserMessages,
    type GraphLayoutChooserProps,
    type GraphLegendEntry,
    type GraphLegendMessages,
    type GraphLegendProps,
    type GraphMenuItem,
    type GraphMenuProps,
    type GraphNode,
    type MenuPoint,
    type LayoutFunction,
    type NodeClick,
    type GraphPlace,
    type GraphSearchMessages,
    type GraphSearchProps,
    type GraphStyle,
    type EdgeRule,
    type GraphTypeLabels,
    type GraphViewMessages,
    type GraphViewProps,
    type LayoutRoom,
    type NodeBox,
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
  const found: FoundNodes<TermNode> = findNodes(nodes, "h");
  const codes: string[] = found.matches.map(({ data }) => data.code);
  // What was found is not the application's to change
  const changeable: FoundNodes["matches"] extends unknown[] ? true : false =
    false;

  // Layouts of its own: they read the application's fields, and answer at once or later
  const byCode: LayoutFunction<TermNode, Relation> = (
    { nodes, edges },
    { direction },
  ) => {
    const evidence = edges.reduce((sum, edge) => sum + edge.evidence, 0);
    const placeOf = ({ data }: TermNode): GraphPlace => ({
      x: data.code.length * evidence,
      y: direction === "TB" ? -data.synonyms.length : 0,
    });
    return new Map(nodes.map((node) => [node.id, placeOf(node)]));
  };
  // One that builds on another passes on what it is told
  const later: LayoutFunction<TermNode, Relation> = (data, options, room) =>
    Promise.resolve(byCode(data, options, room));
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

  // The props of each component by their name, as an application hands them on from a component of its own
  const words: Partial<GraphViewMessages> = { fit: "All of it" };
  const typeLabels: GraphTypeLabels = {
    node: { organ: "Organ" },
    edge: { is_a: "is a" },
  };
  const viewProps: GraphViewProps<TermNode, Relation> = {
    nodes,
    edges,
    label: "Handed on",
    layout: byCode,
    onnodeclick: choose,
    onnodedblclick: choose,
    oncurrent: ({ data }) => data.code,
    onnodepoint: (node) => node?.data.code,
    pointedNode: "a",
    ondataissue: hear,
    showEdge: ({ evidence }) => evidence > 0,
    messages: words,
    typeLabels,
  };
  const plainProps: GraphViewProps = {
    nodes: plain,
    edges: plainEdges,
    label: "Handed on, of the package's types",
  };
  const searchWords: Partial<GraphSearchMessages> = { none: "Nothing" };
  const searchProps: GraphSearchProps<TermNode> = {
    nodes,
    onchoose: ({ data }) => data.code,
    messages: searchWords,
  };
  const hidden: Record<GraphLegendEntry["kind"], string[]> = {
    node: [],
    edge: ["is_a"],
  };
  const legendWords: Partial<GraphLegendMessages> = { nodes: "Terms" };
  const legendProps: GraphLegendProps = {
    typeLabels,
    hidden,
    ontoggle: ({ kind, type }) => hidden[kind].push(type),
    messages: legendWords,
  };
  const chooserWords: Partial<GraphLayoutChooserMessages> = {
    names: { auto: "By itself" },
  };
  const chooserProps: GraphLayoutChooserProps = {
    layouts: ["auto", "force"],
    layout: undefined,
    onchoose: (one) => (layout = one),
    messages: chooserWords,
  };
  // And all of a component's props are in its type: one that the type lacks would be a key too many
  type Same<One, Other> = [keyof One, keyof Other] extends [
    keyof Other,
    keyof One,
  ]
    ? true
    : false;
  const same: [
    Same<GraphViewProps, ComponentProps<typeof GraphView>>,
    Same<GraphSearchProps, ComponentProps<typeof GraphSearch>>,
    Same<GraphLegendProps, ComponentProps<typeof GraphLegend>>,
    Same<GraphMenuProps, ComponentProps<typeof GraphMenu>>,
    Same<GraphLayoutChooserProps, ComponentProps<typeof GraphLayoutChooser>>,
  ] = [true, true, true, true, true];
  // A mark belongs to a kind of relation, and is refused anywhere else
  const struck: GraphStyle = {
    edgeTypes: {
      excludes: { mark: "struck", line: "dashed" },
      is_a: { mark: undefined },
    },
  };
  type Kinds = NonNullable<GraphStyle["edgeTypes"]>;
  type Mark = NonNullable<NonNullable<Kinds[string]>["mark"]>;
  const marks: Mark extends "struck" ? true : false = true;
  type IsMarked<Style> = "mark" extends keyof NonNullable<Style> ? true : false;
  type OfRule = Extract<EdgeRule, { values: object }>["values"][string];
  type OfStates = NonNullable<NonNullable<GraphStyle["states"]>["edge"]>;
  type OfFunction = ReturnType<NonNullable<GraphViewProps["edgeStyle"]>>;
  const elsewhere: [
    IsMarked<GraphStyle["edge"]>,
    IsMarked<OfRule>,
    IsMarked<OfStates["muted"]>,
    IsMarked<OfFunction>,
  ] = [false, false, false, false];
  // A box belongs to a type of nodes, and is refused anywhere else
  const box: NodeBox = {
    maxWidth: 200,
    noteBy: "code",
    textColor: { light: "#000000", dark: "#ffffff" },
  };
  const boxed: GraphStyle = {
    nodeTypes: { organ: { box }, plain: { box: {}, color: "#00000000" } },
  };
  type OfType = NonNullable<GraphStyle["nodeTypes"]>[string];
  const boxes: "box" extends keyof OfType ? true : false = true;
  type IsBoxed<Style> = "box" extends keyof NonNullable<Style> ? true : false;
  type OfNodeStates = NonNullable<NonNullable<GraphStyle["states"]>["node"]>;
  const unboxed: [
    IsBoxed<GraphStyle["node"]>,
    IsBoxed<OfNodeStates["muted"]>,
    IsBoxed<ReturnType<NonNullable<GraphViewProps["nodeStyle"]>>>,
  ] = [false, false, false];
  // A layout may be told the room: how large each node is drawn, and what the view shows
  const roomy: LayoutFunction<TermNode, Relation> = (
    { nodes },
    _options,
    room: LayoutRoom,
  ) => {
    const tall = room.view.height + room.view.width;
    return new Map(
      nodes.map(({ id }) => {
        const { width, height } = room.sizeOf(id);
        return [id, { x: width, y: height + tall }];
      }),
    );
  };

  // A word that a translation may not have yet leaves the component its own
  const maybe = undefined as string | undefined;
  const maybeCount = undefined as ((count: number) => string) | undefined;
  const entries: GraphMenuItem[] = [{ label: "Expand", onselect: () => {} }];
  let point = $state.raw<MenuPoint>();
  const menuProps: GraphMenuProps = {
    at: undefined,
    items: entries,
    label: "Heart",
    onclose: () => (point = undefined),
  };
</script>

<p>{chosen?.data.synonyms.join()} {codes.join()} {changeable} {same}</p>
<p>{marks} {elsewhere}</p>
<p>{boxes} {unboxed}</p>
<GraphLegend graphStyle={boxed} />
<GraphView {nodes} {edges} label="Told the room" layout={roomy} />
<GraphLegend graphStyle={struck} />
<GraphMenu {...menuProps} at={point} />
<GraphView {...viewProps} />
<GraphView {...plainProps} />
<GraphSearch {...searchProps} />
<GraphLegend {...legendProps} />
<GraphLayoutChooser {...chooserProps} />
<!-- Words that may be undefined, where the application's options are exact -->
<GraphView
  {nodes}
  {edges}
  label="Words that may be missing"
  messages={{ empty: maybe, node: undefined, asText: maybeCount }}
/>
<GraphSearch
  {nodes}
  onchoose={(node) => (chosen = node)}
  messages={{ none: maybe, count: maybeCount }}
/>
<GraphLegend messages={{ nodes: maybe }} />
<GraphLayoutChooser
  layouts={["auto"]}
  layout="auto"
  onchoose={() => {}}
  messages={{ label: maybe, automatic: undefined }}
/>
<GraphLayoutChooser
  layouts={["auto"]}
  layout="auto"
  onchoose={() => {}}
  messages={{ names: { auto: maybe } }}
/>
<GraphSearch {nodes} onchoose={(node) => (chosen = node)} />
<GraphSearch {nodes} onchoose={(node: TermNode) => (chosen = node)} />
<GraphLegend nodeTypes={["organ"]} />
<GraphView
  {nodes}
  {edges}
  label="Own types"
  onnodeclick={choose}
  onnodedblclick={(node, { additive }) => additive && node.data.code}
  ondataissue={hear}
  nodeStyle={({ data }) => (data.code === "H" ? { size: 12 } : undefined)}
  edgeStyle={({ evidence }) => ({ width: evidence })}
  showNode={({ data }: TermNode) => data.synonyms.length > 0}
  showEdge={({ type }: Relation) => type === "is_a"}
  onnodecontextmenu={({ data }, at) => {
    point = at;
    return data.code;
  }}
  onedgecontextmenu={({ evidence }, { x }) => evidence + x}
  onbackgroundcontextmenu={({ y }) => y}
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
  layout={({ nodes, edges }, _options, room: LayoutRoom) =>
    byCode({ nodes, edges }, {}, room)}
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
