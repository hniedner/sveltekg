<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphMinimap,
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphViewProps,
  } from "@coding_doc/sveltekg";

  // Graphs of boxes whose drawing is as high as they need, synthetic data: ?case=content-… The spec
  // (site/browser/content-height.spec.ts) reads the heights that the drawing has had from window.heights, and how often
  // the page's own layout was asked from window.asked. The red box is the first one, the blue one the last
  interface Props {
    page: string;
  }
  const props: Props = $props();
  const scene = untrack(() => props.page).slice("content-".length);
  const has = (word: string) => scene.split("-").includes(word);

  const NAME = "Carcinoma of the urinary bladder";
  const tree = (count: number, of = ""): [GraphNode[], GraphEdge[]] => {
    const leaves = Array.from({ length: count }, (_, i) => ({
      id: `${of}n${i}`,
      label: `${NAME} ${i}`,
      type: i === 0 ? "red" : i === count - 1 ? "blue" : "term",
    }));
    return [
      [{ id: `${of}root`, label: "All of them", type: "term" }, ...leaves],
      leaves.map(({ id }) => ({ source: `${of}root`, target: id })),
    ];
  };
  const first = has("low") ? 4 : 40;
  // Groups under one root, of which the second, blue, shows 8 of its 60 and a node that stands for the others. Its eighth
  // is red and the root green
  const grouped = (isOpen: boolean): [GraphNode[], GraphEdge[]] => {
    const under = (group: string, size: number, type = "term") => [
      { id: group, label: `Concepts that ${group}`, type, over: "root" },
      ...Array.from({ length: size }, (_, i) => ({
        ...{ id: `${group}${i}`, label: `${NAME} ${i}`, over: group },
        type: type === "blue" && i === 7 ? "red" : "term",
      })),
    ];
    const rest = {
      id: "more",
      label: "52 more",
      type: "term",
      over: "are in the list",
    };
    const below = [
      ...[
        ...(hasFirst ? under("come first", 2) : []),
        ...under("are in the list", isOpen ? 60 : 8, "blue"),
      ],
      // Two further ranks, the last one teal
      ...(isDeep
        ? [
            { id: "d1", label: NAME, type: "term", over: "are in the list0" },
            { id: "d2", label: NAME, type: "teal", over: "d1" },
          ]
        : []),
      ...[...(isOpen ? [] : [rest]), ...under("come last", isLonger ? 20 : 12)],
    ];
    return [
      [{ id: "root", label: "All of them", type: "green" }, ...below],
      below.map(({ id, over }) => ({ source: over, target: id })),
    ];
  };

  let count = $state(first);
  let of = $state("");
  let isLong = $state(false);
  let isOpen = $state(has("opened"));
  let isLonger = $state(false);
  let hasFirst = $state(true);
  let isDeep = $state(false);
  let isContent = $state(!has("plain"));
  let isHidden = $state(has("hidden"));
  let isNarrow = $state(has("narrow"));
  const made = $derived(has("list") ? grouped(isOpen) : tree(count, of));
  const parts = $derived(has("parts") ? tree(6, "other ") : [[], []]);
  const nodes = $derived(
    [...made[0], ...parts[0]].map((node) =>
      isLong && node.id === `${of}n1`
        ? { ...node, label: `${NAME} `.repeat(6) }
        : node,
    ),
  );
  const edges = $derived([...made[1], ...parts[1]]);

  let asked = 0;
  // In one column, 60 px for each
  const column: NonNullable<GraphViewProps["layout"]> = (
    { nodes },
    _options,
    { view },
  ) => {
    asked += 1;
    Object.assign(window, { asked, told: view });
    return new Map(nodes.map(({ id }, i) => [id, { x: 0, y: -60 * i }]));
  };
  const box = has("dots") ? undefined : {};
  let graph = $state<object>();
  onMount(() => {
    const heights: number[] = [];
    Object.assign(window, { graph, heights });
    const drawing = document.querySelector(".skg-drawing")!;
    const observer = new ResizeObserver(() => {
      heights.push(drawing.clientHeight);
    });
    observer.observe(drawing);
    return () => observer.disconnect();
  });
  const buttons: [string, () => void][] = [
    ["More", () => (count += 1)],
    ["Few", () => (count = 4)],
    ["Open", () => (isOpen = true)],
    ["Close", () => (isOpen = false)],
    ["Deep", () => (isDeep = !isDeep)],
    ["First", () => (hasFirst = !hasFirst)],
    ["Last", () => (isLonger = true)],
    ["Longer", () => (isLong = true)],
    ["Other", () => ((of = "second "), (count = 50))],
    ["Narrow", () => (isNarrow = true)],
    ["Toggle", () => (isContent = !isContent)],
    ["Show", () => (isHidden = false)],
  ];
</script>

<div
  class={[
    "content",
    isNarrow && "content-narrow",
    has("share") && "content-share",
    has("limit") && "content-limit",
  ]}
  hidden={isHidden}
>
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Content"
    height={isContent ? "content" : undefined}
    layout={has("own") ? column : "hierarchy"}
    layoutOptions={{ direction: isNarrow ? "TB" : "LR" }}
    graphStyle={{
      nodeTypes: {
        term: { color: "#808080", ...(box && { box }) },
        red: { color: "#d00000", ...(box && { box }) },
        teal: { color: "#00a0a0", ...(box && { box }) },
        green: { color: "#00a000", ...(box && { box }) },
        blue: { color: "#0000d0", ...(box && { box }) },
      },
    }}
    controls={has("below") ? "below" : true}
  >
    {#if has("map")}<GraphMinimap />{/if}
  </GraphView>
</div>
<main>
  <h1>SvelteKG test site: as high as its content</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
</main>
