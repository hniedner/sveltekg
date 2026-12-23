<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type LayoutOptions,
  } from "@coding_doc/sveltekg";

  // The pages about a graph that is shown whole with its labels, synthetic data. ?case=whole-BT and -TB have a tree of
  // twelve nodes in that direction, -LR and -RL one of ten, whole-force has the twelve in the force layout and whole-narrow
  // one parent with eleven children, whole-large
  // 900 nodes, all three in a drawing 360 px wide. In all but the last the nodes
  // have the room to be drawn at their size, and the outermost label is longer than what is free beside its node. Each node
  // of the small graphs has a colour of its own, by which the browser specs find it, and one without red, green or blue,
  // so that at its rim it looks like no other; the labels are orange. The drawing has
  // no buttons over it, which would cover nodes in its corner.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page).replace("whole-", "");

  const COLOURS = [
    "#0000d0",
    "#00a000",
    "#d000d0",
    "#00a0a0",
    "#006000",
    "#0060ff",
    "#006060",
    "#800080",
    "#00e000",
    "#707000",
    "#00d0ff",
    "#900000",
  ];
  const NAMES = [
    "Means of transport",
    "Any road vehicle",
    "Watercraft",
    "Aircraft",
    "Car",
    "Bicycle",
    "Goods train",
    "Ship",
    "Sailing boat",
    "Passenger plane",
    "Glider",
    "Police helicopter",
  ];
  const TREE = [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3];
  const PARENTS: Record<string, number[]> = {
    large: [],
    narrow: TREE.map(() => 0),
    LR: [0, 0, 0, 1, 1, 2, 2, 3, 3],
    RL: [0, 0, 0, 1, 1, 2, 2, 3, 3],
  };
  const named = (names: readonly string[]): GraphNode[] =>
    names.map((label, i) => ({ id: `n${i}`, label }));
  const under = (parents: readonly number[]): GraphEdge[] =>
    parents.map((parent, i) => ({
      source: `n${i + 1}`,
      target: `n${parent}`,
    }));

  const parents = PARENTS[page] ?? TREE;
  const large = page === "large";
  const isNarrow = large || page === "narrow" || page === "force";
  const direction = (["TB", "LR", "RL"] as const).find((it) => it === page);
  const layoutOptions: LayoutOptions = direction ? { direction } : {};
  const layout = large ? "grid" : page === "force" ? "force" : "hierarchy";
  const edges = [
    ...under(parents),
    // Of the narrow one's children the outermost two have two edges, so that their labels come before those around them.
    // That of the first is long enough to reach the next node in its row
    ...(page === "narrow" ? ["n1", "n8"] : []).map((source) => ({
      source,
      target: "n0",
      type: "also",
    })),
  ];

  let names = $state.raw<readonly string[]>(
    large
      ? Array.from({ length: 900 }, (_, i) => `Concept ${i}`)
      : NAMES.slice(0, parents.length + 1),
  );
  let hasLargeFont = $state(false);
  let width = $state(1);
  let graph = $state<{ fit(): void; relayout(): void; zoomIn(): void }>();

  // In the large graph the outermost only
  const colourOf = (id: string) =>
    large
      ? { n0: COLOURS[0], n899: COLOURS[1] }[id]
      : COLOURS[Number(id.slice(1))];

  const buttons: [string, () => void][] = [
    ["Larger font", () => (hasLargeFont = true)],
    ["Longer labels", () => (names = names.map((name) => `${name} (new)`))],
    ["Wider edges", () => (width = 3)],
    ["Closer", () => graph?.zoomIn()],
    ["Show it whole", () => graph?.fit()],
    ["Lay out again", () => graph?.relayout()],
  ];
</script>

<main>
  <h1>SvelteKG test site: a whole graph</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <div
    class={[
      "orange-labels",
      isNarrow ? "phone" : "wide",
      { larger: hasLargeFont },
    ]}
  >
    <GraphView
      bind:this={graph}
      nodes={named(names)}
      {edges}
      label="Whole"
      {layout}
      {layoutOptions}
      graphStyle={{
        node: { color: "#cccccc" },
        edge: { color: "#dddddd", width },
      }}
      nodeStyle={({ id }: GraphNode) => ({ color: colourOf(id) })}
      controls={false}
    />
  </div>
</main>
