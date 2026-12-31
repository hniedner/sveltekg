<script lang="ts">
  import { onMount } from "svelte";
  import {
    GraphMinimap,
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type PictureOptions,
  } from "@coding_doc/sveltekg";
  import {
    LARGE,
    lineOf,
    MARKERS,
    NAMES,
    ON_DARK,
    OVER,
    RADIUS,
    STATES,
  } from "../../test/marked-lines.ts";

  // The page about kinds of relations that do not hold, whose lines are struck, synthetic data. ?case=marks. Each kind has
  // one line (test/marked-lines.ts). The marks come and go by a button, so that a spec sees what they add to the picture.
  // The overview map is beside the drawing, so that a screenshot of one has nothing of the other. The specs call the
  // graph's methods as `window.graph`.
  const nodeAt = (at: readonly [number, number], size = RADIUS) => ({
    ...{ id: at.join(" "), label: "" },
    type: size === LARGE ? "large" : undefined,
  });
  const ends = NAMES.flatMap((name) => {
    const { from, to, width } = lineOf(name);
    const size = width > 4 ? LARGE : RADIUS;
    return [nodeAt(from, size), nodeAt(to, size)];
  });
  const nodes: GraphNode[] = [
    ...new Map([...ends, nodeAt(OVER)].map((node) => [node.id, node])).values(),
  ];
  const edges: GraphEdge[] = NAMES.map((name) => {
    const { from, to } = lineOf(name);
    return {
      ...{ id: name, source: from.join(" "), target: to.join(" ") },
      ...{ type: name, status: name },
    };
  });
  // The graph's y grows upwards
  const layout = () =>
    new Map(
      nodes.map(({ id }) => {
        const [x, y] = id.split(" ").map(Number);
        return [id, { x, y: -y }] as const;
      }),
    );

  const COLOURS = Object.fromEntries(
    Object.values(MARKERS).map(({ at, color }) => [at.join(" "), color]),
  );
  const nodeStyle = ({ id }: GraphNode) => ({ color: COLOURS[id] });

  // Read by `edgeTypes` alone: everywhere else it is to do nothing
  const struck = { mark: "struck" };
  let hasMarks = $state(false);
  const mark = $derived(hasMarks ? struck : {});
  const graphStyle = $derived({
    node: { color: "#808080", size: RADIUS },
    nodeTypes: { large: { size: LARGE } },
    edge: mark,
    edgeRules: [{ by: "status", values: { plain: mark } }],
    states: {
      edge: {
        hovered: { color: STATES.hovered, ...mark },
        selected: { color: STATES.selected, width: 4, ...mark },
        muted: { color: STATES.muted, ...mark },
      },
    },
    edgeTypes: Object.fromEntries(
      NAMES.map((name) => {
        const { color, width, line, curved, struck } = lineOf(name);
        const pair = { light: color, dark: ON_DARK };
        return [
          name,
          {
            ...{ width, line, curved, color: name === "usual" ? pair : color },
            ...(struck ? mark : {}),
          },
        ];
      }),
    ),
  } as GraphStyle);
  const edgeStyle = $derived(({ type }: GraphEdge) =>
    type === "plain" ? mark : {},
  );

  interface Methods {
    zoomIn(): void;
    toPng(options?: PictureOptions): Promise<Blob>;
  }
  let graph = $state<Methods>();
  onMount(() => void Object.assign(window, { graph }));

  let hasStates = $state(false);
  let isHiding = $state(false);
  const buttons: [string, () => void][] = [
    ["Marks", () => (hasMarks = !hasMarks)],
    ["States", () => (hasStates = true)],
    ["Hide", () => (isHiding = true)],
  ];
</script>

<div class="marks orange-labels map-beside">
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Marks"
    controls={false}
    draggable
    {layout}
    {graphStyle}
    {nodeStyle}
    {edgeStyle}
    selectedEdges={hasStates ? ["usual", "short"] : []}
    pointedEdge={hasStates ? "dashed" : undefined}
    spotlight={hasStates ? lineOf("thin").to.join(" ") : undefined}
    hidden={isHiding ? { edge: ["usual"] } : undefined}
    showNode={isHiding
      ? ({ id }: GraphNode) => id !== lineOf("wide").to.join(" ")
      : undefined}
  >
    <GraphMinimap />
  </GraphView>
</div>
<main>
  <h1>SvelteKG test site: marks</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
</main>
