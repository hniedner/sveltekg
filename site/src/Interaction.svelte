<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type NodeClick,
  } from "@coding_doc/sveltekg";

  // The pages about the pointer, the states and the view, synthetic data. ?case=act-… chooses one. Each node has a
  // colour of its own, by which the browser specs find it, and the application's state is what the buttons set.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: "#00a0a0",
    added: "#806040",
  };
  // Nine small nodes in a grid with labels for which there is no room, but for that of a node under the pointer
  const small = page === "act-hover";
  const node = (id: string): GraphNode => ({
    id,
    label: small
      ? `Node ${id}, whose label is far longer than two hundred pixels are`
      : "",
  });
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
    type: "part_of",
  });

  let nodes = $state.raw(
    (small ? [..."abcdefghi"] : ["a", "b", "c", "d", "e"]).map(node),
  );
  const edges = small
    ? [link("a", "b")]
    : [link("a", "b"), link("b", "c"), link("c", "d"), link("d", "e")];

  let selected = $state.raw<string[]>([]);
  let spotlight = $state<string>();
  let hidden = $state<string>();
  let mutedColor = $state<string>();
  // act-moved-…: what the page then shows of a node that is pressed pushes the drawing down, by 30 pixels or by the 80
  // from row to row; or the node goes. act-moved-menu listens to what asks for a menu too
  const pushes = page.startsWith("act-moved");
  let about = $state<string>();
  function oncurrent({ id }: GraphNode) {
    if (page === "act-moved-gone")
      // Not the one that is current then
      hidden ??= id;
    else if (pushes) about = id;
  }
  const graphStyle = $derived<GraphStyle>({
    node: { size: small ? 4 : 20 },
    edge: { color: "#999999", width: small ? 2 : 6 },
    ...(mutedColor && {
      states: { node: { muted: { color: mutedColor } } },
    }),
  });
  const events = $state<string[]>([]);
  let graph = $state<{
    relayout(): void;
    fit(): void;
    flyTo(id: string): void;
  }>();

  // Plain variables: counting in a callback is no change of state
  let calls = 0;
  let marked = 0;
  let since = $state<number>();

  function nodeStyle({ id }: GraphNode) {
    calls += 1;
    return { color: COLOURS[id] };
  }
  function edgeStyle() {
    calls += 1;
    return undefined;
  }

  const showNode = ({ id }: GraphNode) => id !== hidden;
  const onnodeclick = (of: GraphNode, how: NodeClick) =>
    events.push(`click ${of.id}${how.additive ? " additive" : ""}`);
  const onbackgroundclick = () => events.push("background");
  const onnodedblclick =
    page === "act-dblclick" || pushes
      ? (of: GraphNode, how: NodeClick) =>
          events.push(`double click ${of.id}${how.additive ? " additive" : ""}`)
      : undefined;
  const menus = page === "act-moved-menu" && {
    onnodecontextmenu: ({ id }: GraphNode) => events.push(`menu ${id}`),
    onedgecontextmenu: ({ source, target }: GraphEdge) =>
      events.push(`menu ${source}-${target}`),
    onbackgroundcontextmenu: () => events.push("menu background"),
  };

  const buttons: [string, () => void][] = [
    ["Select a and b", () => (selected = ["a", "b"])],
    ["Select nothing", () => (selected = [])],
    ["Spotlight a", () => (spotlight = "a")],
    ["No spotlight", () => (spotlight = undefined)],
    ["Mute in olive", () => (mutedColor = "#808000")],
    ["Hide a", () => (hidden = "a")],
    ["Hide c", () => (hidden = "c")],
    ["Show all", () => (hidden = undefined)],
    ["Add a node", () => (nodes = [...nodes, node("added")])],
    ["Lay out again", () => graph?.relayout()],
    ["Show it whole", () => graph?.fit()],
    ["Fly to a", () => graph?.flyTo("a")],
    ["Fly to c", () => graph?.flyTo("c")],
    ["Fly to nobody", () => graph?.flyTo("nobody")],
    ["Mark the style calls", () => (marked = calls)],
    ["Count the style calls", () => (since = calls - marked)],
  ];
</script>

<main>
  <h1>SvelteKG test site: interaction</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <p>Style calls: <output aria-label="Style calls">{since}</output></p>
  {#if about}
    <div class={["about", page === "act-moved-far" && "about-far"]}>
      {about}
    </div>
  {/if}
  <div class="orange-labels">
    <GraphView
      bind:this={graph}
      {nodes}
      {edges}
      label="Interaction"
      layout="grid"
      {graphStyle}
      {nodeStyle}
      {edgeStyle}
      {selected}
      {spotlight}
      {showNode}
      draggable={page !== "act-pan"}
      {onnodeclick}
      {onnodedblclick}
      {onbackgroundclick}
      {oncurrent}
      {...menus}
    />
  </div>
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
