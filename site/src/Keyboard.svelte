<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type NodeClick,
  } from "@coding_doc/sveltekg";

  // The pages about the keyboard, synthetic data: a grid of three by three, a b c over d e f over g h i, so that e is
  // in the middle. Each node has a colour of its own, by which the browser specs find it. ?case=keys listens to double
  // clicks and passes a selection, keys-plain does neither, keys-two has two graphs, keys-fly sends the view to each current node, keys-ink-… gives e the colour
  // after the dash. The buttons above the graph are pressed by script where the focus is to stay in it, and the page
  // lists what it heard and which keys the graph left to it.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const plain = page === "keys-plain";
  const two = page === "keys-two";
  const ink = page.startsWith("keys-ink-") ? page.slice(9) : undefined;

  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: ink ? `#${ink}` : "#00a0a0",
    f: "#00ffff",
    g: "#808000",
    h: "#ff6600",
    i: "#6000c0",
    z: "#00a0a0",
  };
  const node = (id: string): GraphNode => ({
    id,
    label: `Node ${id}`,
    type: id === "e" ? "organ" : undefined,
  });
  const nine = [..."abcdefghi"].map(node);
  // One edge along the lowest row, to press on
  const edge: GraphEdge[] = [{ source: "h", target: "i" }];

  let nodes = $state.raw(nine);
  let edges = $state.raw(edge);
  let selected = $state.raw<string[]>([]);
  let hidden = $state.raw<string[]>([]);
  let narrow = $state(false);
  let graph = $state<{ fit(): void; flyTo(id: string): void }>();
  const events = $state<string[]>([]);
  const keys = $state<string[]>([]);

  const showNode = ({ id }: GraphNode) => !hidden.includes(id);
  const only = (ids: string) => nine.filter(({ id }) => !ids.includes(id));
  const own = (of: GraphNode) => (nodes.includes(of) ? "" : " (a copy)");

  const words = {
    controls: "Look around",
    zoomIn: "Closer",
    zoomOut: "Further",
    fit: "All of it",
    keys: "The keys of this page",
    node: (label: string, type: string | undefined) =>
      `${label}, ${type ?? "no type"}`,
  };

  const buttons: [string, () => void][] = [
    ["Select c and h", () => (selected = ["c", "h"])],
    ["Select a and i", () => (selected = ["a", "i"])],
    ["Select e", () => (selected = ["e"])],
    ["Select nothing", () => (selected = [])],
    ["Hide c", () => (hidden = ["c"])],
    ["Hide b, d, e and h", () => (hidden = ["b", "d", "e", "h"])],
    ["Hide all", () => (hidden = nine.map(({ id }) => id))],
    ["Show all", () => (hidden = [])],
    [
      "Remove b, d, e and h",
      () => {
        edges = [];
        nodes = only("bdeh");
      },
    ],
    [
      "Other data",
      () => {
        edges = [];
        nodes = [node("z")];
      },
    ],
    ["Narrow", () => (narrow = true)],
    ["Fit", () => graph?.fit()],
  ];

  // After the graph has had the key: whether it kept it from the browser
  function onkeydown(event: KeyboardEvent): void {
    const { key, ctrlKey, metaKey, altKey, shiftKey } = event;
    if (["Tab", "Control", "Meta", "Alt", "Shift"].includes(key)) return;
    const held = [
      ctrlKey && "Control+",
      metaKey && "Meta+",
      altKey && "Alt+",
      shiftKey && "Shift+",
    ].filter(Boolean);
    const did = event.defaultPrevented ? "taken" : "left";
    keys.push(`${held.join("")}${key === " " ? "Space" : key} ${did}`);
  }
</script>

<svelte:window {onkeydown} />

<main>
  <h1>SvelteKG test site: keyboard</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <button type="button">Before</button>
  <div class={{ keys: !narrow, narrow }}>
    <GraphView
      bind:this={graph}
      {nodes}
      {edges}
      label="Keyboard"
      layout="grid"
      graphStyle={{ node: { size: 14 }, edge: { color: "#999999", width: 8 } }}
      nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
      selected={plain ? undefined : selected}
      {showNode}
      controls={!two}
      messages={words}
      onnodeclick={(of: GraphNode, { additive }: NodeClick) =>
        events.push(`click ${of.id}${additive ? " additive" : ""}${own(of)}`)}
      onnodedblclick={plain
        ? undefined
        : (of: GraphNode, { additive }: NodeClick) =>
            events.push(
              `double ${of.id}${additive ? " additive" : ""}${own(of)}`,
            )}
      oncurrent={(of: GraphNode) => {
        events.push(`current ${of.id}${own(of)}`);
        if (page === "keys-fly") graph?.flyTo(of.id);
      }}
    />
  </div>
  {#if two}
    <div class="keys">
      <GraphView
        nodes={nine}
        edges={[]}
        label="Second"
        layout="grid"
        controls={false}
        messages={{ ...words, keys: "The keys of the second graph" }}
        oncurrent={(of: GraphNode) => events.push(`second ${of.id}`)}
      />
    </div>
  {/if}
  <button type="button">After</button>
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
  <ul aria-label="Keys">
    {#each keys as key, index (index)}
      <li>{key}</li>
    {/each}
  </ul>
</main>
