<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphMinimap,
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type LayoutRoom,
    type PictureOptions,
  } from "@coding_doc/sveltekg";

  // The pages about nodes that are boxes, synthetic data: ?case=boxes-… Each type has one node, or nodes of one look,
  // and a colour of its own, by which the specs find it (site/browser/node-boxes.spec.ts). The page's own layout puts the
  // nodes where `at` says, in pixels with y upwards, and lists what it is told of their sizes. The specs call the graph's
  // methods as `window.graph`.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const scene = untrack(() => props.page).slice("boxes-".length);
  const hasNoBox = new URLSearchParams(location.search).has("plain");

  type At = readonly [number, number];
  type Look = NonNullable<GraphStyle["nodeTypes"]>[string];
  interface Node extends GraphNode {
    at: At;
    code?: string;
  }
  const FILL = {
    red: "#d00000",
    blue: "#0000d0",
    green: "#00a000",
    violet: "#d000d0",
    teal: "#00a0a0",
    yellow: "#f0e040",
  };
  const node = (id: keyof typeof FILL, at: At, label: string): Node => ({
    ...{ id, label, at, type: id },
  });
  const filled = (color: string, box: Look["box"] = {}): Look => ({
    ...{ color, borderWidth: 0, box },
  });
  const CUT =
    "Adenocarcinoma of the gastric cardia with regional spread to the lymph nodes of the lesser curvature and beyond";
  const WORD = "𝔸".repeat(80);
  const NOTE = "a note that is by far longer than the box is wide";
  const SHORT = "Cyst";
  const BOXES = Object.fromEntries(
    Object.entries(FILL).map(([name, color]) => [name, filled(color)]),
  );

  interface Scene {
    nodes: Node[];
    edges?: GraphEdge[];
    types?: Record<string, Look>;
  }
  const TEXTS: Scene = {
    nodes: [
      node("red", [0, 0], "Carcinoma of the urinary bladder"),
      node("blue", [300, 0], CUT),
      node("green", [600, 0], WORD),
      { ...node("violet", [0, -200], SHORT), code: NOTE },
      node("yellow", [300, -200], "Ulcer of the skin"),
      node("teal", [600, -200], "Ulcer of the skin"),
    ],
    types: {
      ...BOXES,
      blue: filled(FILL.blue, { maxLines: 3 }),
      violet: filled(FILL.violet, { noteBy: "code" }),
      // A shape and a size, which do nothing for a box
      teal: {
        ...filled(FILL.teal, { textColor: "#ffff00" }),
        ...{ shape: "triangle", size: 60 },
      },
    },
  };
  const DOT: Node = { id: "dot", label: "", at: [0, 120] };
  const SCENES: Record<string, () => Scene> = {
    texts: () => TEXTS,
    one: () => ({ nodes: [node("red", [0, 0], SHORT)] }),
    // Built-in layouts give boxes no room: one alone, so that no other lies over it
    builtin: () => ({
      nodes: [node("red", [0, 0], "Carcinoma of the urinary bladder"), DOT],
    }),
    pair: () => ({
      nodes: [
        node("red", [-150, 0], "Carcinoma of the urinary bladder"),
        node("blue", [150, 0], "Ulcer of the skin"),
        DOT,
      ],
    }),
    far: () => ({
      nodes: [
        node("red", [-3000, 0], "Carcinoma of the urinary bladder"),
        node("blue", [3000, 0], "Ulcer of the skin"),
      ],
    }),
    // As far, with a thin border
    rims: () => ({
      nodes: [
        node("red", [-3000, 0], "Carcinoma of the urinary bladder"),
        node("blue", [3000, 0], "Ulcer of the skin"),
      ],
      types: {
        ...BOXES,
        red: {
          color: FILL.red,
          borderColor: "#00ff00",
          borderWidth: 1.5,
          box: {},
        },
      },
    }),
    // Two boxes that the layout sets as far apart as the view it is told of is wide, or high
    "fill-width": () => ({
      nodes: [node("red", [-1, 0], SHORT), node("blue", [1, 0], SHORT)],
    }),
    "fill-height": () => ({
      nodes: [node("red", [0, 1], SHORT), node("blue", [0, -1], SHORT)],
    }),
    // Two boxes in the corners of the view that the layout is told of, with the graph's own buttons: one box under them,
    // or none
    "corners-under": () => ({
      nodes: [node("red", [1, 1], SHORT), node("blue", [-1, -1], SHORT)],
    }),
    "corners-beside": () => ({
      nodes: [node("red", [-1, 1], SHORT), node("blue", [1, -1], SHORT)],
    }),
    // A built-in layout, and boxes that come with a button
    "grow-builtin": () => ({
      nodes: Array.from({ length: 49 }, (_, i) => ({
        ...{ id: `n${i}`, label: CUT, at: [0, 0] as At, type: "red" },
        code: CUT,
      })),
      // With a note that no view is wide enough for at 1:1
      types: {
        red: {
          ...{ color: FILL.red, borderWidth: 0 },
          ...(isBoxed && { box: { noteBy: "code" } }),
        },
      },
    }),
    dots: () => ({
      // Two dots, and a box that is hidden, which counts all the same
      nodes: [
        { id: "left", label: "", at: [-100, 0] },
        { id: "right", label: "", at: [100, 0] },
        node("red", [0, 0], SHORT),
      ],
    }),
    whole: () => ({
      nodes: [
        node("red", [0, 0], "Carcinoma of the urinary bladder"),
        node("blue", [2000, 0], CUT),
        node("green", [0, -1200], CUT),
        node("violet", [2000, -1200], "Carcinoma of the urinary bladder"),
      ],
    }),
    // A line from the left to the right passes the middle box, one ends at it
    lines: () => ({
      nodes: [
        node("red", [-300, 0], "Ulcer of the skin"),
        node("green", [0, 0], "Ulcer of the skin"),
        node("blue", [300, 0], "Ulcer of the skin"),
      ],
      edges: [
        { source: "red", target: "blue", type: "passes" },
        { source: "red", target: "green", type: "ends" },
        { source: "blue", target: "green", type: "struck" },
      ],
      types: {
        // Text alone
        red: {
          ...filled("#00000000", { textColor: "#000000" }),
        },
        green: filled("rgba(0, 160, 0, 0.3)"),
        blue: filled(FILL.blue),
      },
    }),
    names: () => ({
      nodes: [
        node("red", [0, 0], CUT),
        node("blue", [350, 0], SHORT),
        // Its name has no room to the right of it but across the box
        { id: "dot", label: "Nodule of the thyroid gland", at: [240, 0] },
      ],
      types: { ...BOXES, red: filled(FILL.red, { maxLines: 3 }) },
    }),
    // Names of about 35 letters, dots 24 px apart, free room to their right
    "dot-names": () => ({
      nodes: [
        node("red", [-700, 0], SHORT),
        ...["first", "second", "third", "fourth", "fifth"].map((which, i) => ({
          ...{ id: which, at: [100, 48 - 24 * i] as At },
          label: `Carcinoma of the ${which} duct, grade 2`,
        })),
      ],
      edges: ["first", "second", "third", "fourth", "fifth"].map((id) => ({
        source: "red",
        target: id,
      })),
    }),
  };

  let isWide = $state(true);
  let isLarger = $state(false);
  let isRenamed = $state(false);
  let isSelected = $state(false);
  let isLit = $state(false);
  let isBoxed = $state(false);
  let events = $state<string[]>([]);
  let calls = $state.raw<string[][]>([]);
  const made = $derived((SCENES[scene] ?? SCENES.pair)());
  const hear = (what: string) => (events = [...events, what]);

  // The room that it is told of, as a list; a graph of which it is told none says so
  const layout = (
    { nodes }: { nodes: readonly Node[] },
    _options: object,
    room?: LayoutRoom,
  ) => {
    const sizes = nodes.map(({ id }) => {
      const size = room?.sizeOf(id);
      return size ? `${id} ${size.width} ${size.height}` : `${id} no size`;
    });
    const view = room?.view;
    queueMicrotask(() => {
      calls = [...calls, [...sizes, `view ${view?.width} ${view?.height}`]];
    });
    if (/^fill-|^corners-/.test(scene)) {
      return new Map(
        nodes.map(({ id, at }) => {
          const { width, height } = room!.sizeOf(id);
          const x = (at[0] * (room!.view.width - width)) / 2;
          const y = (at[1] * (room!.view.height - height)) / 2;
          return [
            id,
            { x: scene === "fill-height" ? 0 : x, y: isLevel ? 0 : y },
          ];
        }),
      );
    }
    // The far nodes of `grow` stand at the edges of the view it is told of
    const across = scene === "grow" ? (view?.width ?? 900) - 350 : 0;
    return new Map(
      nodes.map(({ id, at: [x, y] }) => [
        id,
        { x: across && x > 0 ? across : x, y },
      ]),
    );
  };

  const isLevel = scene === "fill-width";
  const builtin = scene === "builtin" || scene === "grow-builtin";
  const nodes = $derived(
    made.nodes.map((one) =>
      isRenamed && one.id === "red" ? { ...one, label: CUT } : one,
    ),
  );
  // Of a type that no node has
  const unused = $derived(isBoxed ? { nobody: { box: {} } } : {});
  const isPlain = scene === "guard" || hasNoBox;
  const graphStyle: GraphStyle = $derived({
    node: { size: 10, color: "#808080" },
    nodeTypes: isPlain
      ? {
          red: { color: FILL.red, shape: "rectangle" },
          blue: { color: FILL.blue },
          ...unused,
        }
      : (made.types ?? BOXES),
    edge: { color: "#ff00ff", width: 2 },
    edgeTypes: { struck: { mark: "struck" } },
  });

  interface Methods {
    zoomIn(): void;
    zoomOut(): void;
    fit(): void;
    fitNodes(ids: readonly string[]): void;
    toPng(options?: PictureOptions): Promise<Blob>;
  }
  let graph = $state<Methods>();
  onMount(() => void Object.assign(window, { graph }));

  const buttons: [string, () => void][] = [
    ["Narrow", () => (isWide = false)],
    ["Larger", () => (isLarger = true)],
    ["Rename", () => (isRenamed = true)],
    ["Select", () => (isSelected = true)],
    ["Spotlight", () => (isLit = true)],
    ["Box", () => (isBoxed = true)],
  ];
</script>

<div
  class={[
    "boxes map-beside",
    !isWide && "boxes-narrow",
    isLarger && "boxes-larger",
  ]}
>
  <GraphView
    bind:this={graph}
    {nodes}
    edges={made.edges ?? []}
    label="Boxes"
    controls={scene.startsWith("corners-")}
    draggable
    layout={builtin ? "grid" : layout}
    {graphStyle}
    showNode={scene === "dots" ? ({ id }) => id !== "red" : undefined}
    selected={isSelected ? ["red"] : []}
    spotlight={isLit ? "blue" : undefined}
    onnodeclick={({ id }) => hear(`click ${id}`)}
    onnodedblclick={({ id }) => hear(`double ${id}`)}
    onnodecontextmenu={({ id }) => hear(`menu ${id}`)}
    onnodepoint={(one?: GraphNode) => one && hear(`point ${one.id}`)}
    onbackgroundclick={() => hear("background")}
  >
    <GraphMinimap />
  </GraphView>
</div>
<main>
  <h1>SvelteKG test site: boxes</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <ul aria-label="Events">
    {#each events as event, index (index)}<li>{event}</li>{/each}
  </ul>
  <p>Calls: <output aria-label="Calls">{calls.length}</output></p>
  <ul aria-label="Room">
    {#each calls.at(-1) ?? [] as line (line)}<li>{line}</li>{/each}
  </ul>
</main>
