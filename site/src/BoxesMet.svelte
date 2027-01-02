<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphView,
    type GraphNode,
    type GraphStyle,
    type GraphViewProps,
  } from "@coding_doc/sveltekg";

  // Boxes beside other things, synthetic data: ?case=met-… The red box is what the spec looks at
  // (site/browser/boxes-met.spec.ts). The layout puts each node at its `at`, in pixels with y upwards. "Change" gives the
  // graph the second props of the scene.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const scene = untrack(() => props.page).slice("met-".length);

  type At = readonly [number, number];
  interface Node extends GraphNode {
    at: At;
    code?: string;
  }
  type Given = Partial<GraphViewProps<Node>>;
  const box = (label: string, at: At, code?: string): Node => ({
    ...{ id: "red", type: "red", label, at },
    ...(code !== undefined && { code }),
  });
  const dot = (id: string, at: At, label = ""): Node => ({
    ...{ id, label, at },
    ...(id === "blue" && { type: "blue" }),
  });
  // Of the lines, by which the spec finds them
  const LINE = "#ff00ff";
  const styleOf = (maxWidth = 180, noteBy?: string): GraphStyle => ({
    node: { size: 10, color: "#808080", borderWidth: 0 },
    nodeTypes: {
      red: {
        ...{ color: "#d00000", borderWidth: 0 },
        box: { maxWidth, maxLines: 3, ...(noteBy !== undefined && { noteBy }) },
      },
      blue: { color: "#0000d0" },
    },
    edge: { color: LINE, width: 1 },
    edgeTypes: {
      struck: { mark: "struck", curved: true },
      wide: { mark: "struck", width: 10 },
    },
    states: { node: { selected: { borderWidth: 0 } } },
  });
  const WIDE = "a note that makes this box some 300 px wide";
  const ENDS = [dot("left", [-400, 0]), dot("right", [400, 0])];

  const SCENES: Record<string, () => [Given, Given?]> = {
    // A bent line that comes to the box from its short side
    struck: () => [
      {
        nodes: [
          box("Carcinoma of the bladder", [0, 0]),
          dot("from", [-400, -200]),
        ],
        edges: [{ source: "from", target: "red", type: "struck" }],
      },
    ],
    // A wide line that comes to the longer side of a low box
    below: () => [
      {
        nodes: [box("Carcinoma", [0, 0]), dot("from", [0, -300])],
        edges: [{ source: "from", target: "red", type: "wide" }],
      },
    ],
    // A name of one long word is as wide as it may be and has all three lines, in every font
    widened: () => [
      {
        nodes: [
          ...ENDS,
          dot("named", [0, 0], "Skin"),
          box("x".repeat(100), [150, 0]),
        ],
        graphStyle: styleOf(120),
      },
      { graphStyle: styleOf(260) },
    ],
    left: () => [
      {
        nodes: [
          box("Carcinoma of the urinary bladder", [0, 0]),
          dot("far", [3000, 0]),
        ],
        ...{ selected: ["red"], graphStyle: styleOf(60) },
      },
    ],
    out: () => [
      {
        nodes: [box("Carcinoma of the urinary bladder", [0, 0]), ...ENDS],
        ...{ selected: ["red"], graphStyle: styleOf(60) },
      },
    ],
    // 2 px between them at 1:1
    close: () => [
      {
        nodes: [
          ...ENDS,
          dot("blue", [12, 0]),
          { ...box("Ulcer", [-100, 0], WIDE), id: "red" },
        ],
        selected: ["blue"],
      },
    ],
    hidden: () => [
      {
        nodes: [box("Carcinoma of the bladder", [870, 0]), dot("a", [0, 0])],
        showNode: ({ id }) => id !== "red",
      },
      { showNode: undefined },
    ],
    long: () => [
      {
        nodes: [box("term ".repeat(42) + "LEFT", [0, 0])],
        ...{ selected: ["red"], graphStyle: styleOf(80) },
      },
    ],
    // Letters so narrow that 200 of them, which is all that is read of the name of a dot, have room in the box
    wide: () => [
      {
        nodes: [box("ill ".repeat(60) + "LEFT", [0, 0])],
        ...{ selected: ["red"], graphStyle: styleOf(400) },
      },
    ],
    unbroken: () => [
      {
        nodes: [box("START" + "i".repeat(400), [0, 0])],
        ...{ selected: ["red"], graphStyle: styleOf(80) },
      },
    ],
    // Room for the name of the line between the two, but not in the middle of the line
    line: () => [
      {
        nodes: [
          box(
            "Carcinoma of the urinary bladder with spread to lymph nodes",
            [0, 0],
            "a note",
          ),
          dot("under", [0, -95]),
          dot("over", [0, 200]),
        ],
        edges: [{ id: "e", source: "red", target: "under", label: "is a" }],
        ...{ pointedEdge: "e", graphStyle: styleOf(200, "code") },
      },
    ],
    // Of the first graph nothing is a box, and nothing of it is in the second one
    late: () => [
      { nodes: [dot("blue", [0, 0], "Of before")] },
      { nodes: [box("Carcinoma of the bladder", [0, 0])] },
    ],
    // In ranks, which the layout of the package makes. The label of the blue one grows from one line to three
    ranks: () => {
      const inRanks = (label: string): Given => ({
        nodes: [
          { ...box("Organ", [0, 0]), id: "organ", type: "green" },
          box("Carcinoma of the urinary bladder", [0, 0]),
          { ...box(label, [0, 0]), id: "blue", type: "blue" },
          { ...box("Ulcer", [0, 0]), id: "violet", type: "violet" },
        ],
        edges: ["red", "blue", "violet"].map((target) => ({
          ...{ source: "organ", target },
        })),
        graphStyle: {
          ...styleOf(),
          nodeTypes: Object.fromEntries(
            Object.entries({
              green: "#00a000",
              red: "#d00000",
              blue: "#0000d0",
              violet: "#d000d0",
            }).map(([type, color]) => [
              type,
              { color, borderWidth: 0, box: { maxWidth: 140 } },
            ]),
          ),
        },
        ...{ layout: "hierarchy", layoutOptions: { direction: "LR" } },
      });
      return [
        inRanks("Skin"),
        inRanks("Carcinoma of the skin with spread to the nearest lymph nodes"),
      ];
    },
    // Three lines of other looks leave the red box together
    shared: () => [
      {
        nodes: [
          { ...box("Organ", [0, 0]), type: "red" },
          ...["a", "b", "c"].map((id) => ({
            ...{ ...box(`Part ${id}`, [0, 0]), id, type: "pale" },
          })),
        ],
        edges: ["a", "b", "c"].map((target) => ({
          ...{ id: target, source: "red", target, type: `to ${target}` },
        })),
        graphStyle: {
          nodeTypes: {
            red: { color: "#d00000", borderWidth: 0, box: {} },
            pale: { color: "#eeeeee", borderWidth: 0, box: {} },
          },
          edge: { color: "#00a000", width: 4 },
          edgeTypes: {
            "to a": { color: "#0000d0" },
            "to b": { color: "#00a0a0" },
            "to c": { color: "#d000d0" },
          },
          states: { edge: { hovered: { color: "#d000d0" } } },
        },
        ...{ layout: "hierarchy", layoutOptions: { direction: "LR" } },
      },
      { pointedEdge: "c" },
    ],
    // Two boxes that the application has placed, and a line that it has chosen the way of
    way: () => [
      {
        nodes: [
          box("Organ", [0, 0]),
          { ...box("Part", [400, 160]), id: "blue", type: "pale" },
        ],
        edges: [{ id: "e", source: "red", target: "blue" }],
        graphStyle: {
          nodeTypes: {
            red: { color: "#d00000", borderWidth: 0, box: {} },
            pale: { color: "#0000d0", borderWidth: 0, box: {} },
          },
          edge: { color: "#00a000", width: 4, path: "horizontal" },
        },
        onedgeclick: ({ id }) => (document.title = `Clicked ${id}`),
      },
    ],
    // A line from a node to itself, whose way is chosen, and then is not
    loop: () => {
      const looped = (path?: "horizontal"): Given => ({
        graphStyle: {
          nodeTypes: { blue: { color: "#0000d0", size: 20 } },
          edge: { color: "#00a000", width: 4, path },
        },
      });
      return [
        {
          nodes: [dot("blue", [0, 0]), ...ENDS],
          edges: [{ id: "e", source: "blue", target: "blue" }],
          ...looped("horizontal"),
          onedgeclick: ({ id }) => (document.title = `Clicked ${id}`),
        },
        looped(),
      ];
    },
    // The first arrow key goes to the box
    keys: () => [
      {
        nodes: [box("Ox", [0, 0], WIDE), dot("beside", [600, 0])],
        ...{ selected: ["beside"], graphStyle: styleOf(180, "code") },
      },
    ],
  };

  const [first, second] = (SCENES[scene] ?? SCENES.struck)();
  let isChanged = $state(false);
  const given = $derived(isChanged ? { ...first, ...second } : first);
  const layout = ({ nodes }: { nodes: readonly Node[] }) =>
    new Map(nodes.map(({ id, at: [x, y] }) => [id, { x, y }]));

  let graph = $state<object>();
  onMount(() => void Object.assign(window, { graph }));
</script>

<div class="boxes">
  <GraphView
    bind:this={graph}
    nodes={[]}
    edges={[]}
    graphStyle={styleOf()}
    {layout}
    {...given}
    label="Boxes met"
    controls={false}
  />
</div>
<main>
  <h1>SvelteKG test site: boxes beside other things</h1>
  <button type="button" onclick={() => (isChanged = true)}>Change</button>
</main>
