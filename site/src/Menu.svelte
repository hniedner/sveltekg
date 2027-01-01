<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphMenu,
    GraphView,
    type GraphEdge,
    type GraphMenuItem,
    type GraphNode,
    type MenuPoint,
  } from "@coding_doc/sveltekg";

  // The pages about the context menu of the graph, synthetic data: a grid of a b c over d e, each node with a colour of
  // its own. ?case=menu opens the package's menu for a node, an edge and the background. menu-heard only lists what it
  // hears, menu-node, menu-edge and menu-background listen to one of the three, menu-none to none. The page lists what
  // it heard, and for each contextmenu event and each key that asks for a menu whether the graph kept it from the browser.
  // With &short the nodes are small, and the line is 36 long.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const all = page === "menu" || page === "menu-heard";

  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: "#00a0a0",
  };
  const nodes: GraphNode[] = [..."abcde"].map((id) => ({
    id,
    label: `Node ${id}`,
  }));
  const edges: GraphEdge[] = [{ source: "a", target: "b", type: "part_of" }];

  const isShort = new URLSearchParams(location.search).has("short");
  const shortly = () =>
    new Map([
      ["a", { x: 0, y: 300 }],
      ["b", { x: 36, y: 300 }],
      ["c", { x: 600, y: 300 }],
      ["d", { x: 0, y: 0 }],
      ["e", { x: 600, y: 0 }],
    ]);

  let there = $state(true);
  let at = $state.raw<MenuPoint>();
  let label = $state("");
  let items = $state.raw<GraphMenuItem[]>([]);
  const events = $state<string[]>([]);
  const menus = $state<string[]>([]);

  function open(name: string, own: boolean, point: MenuPoint): void {
    const { x, y } = point;
    events.push(`${name}${own ? "" : " (a copy)"} at ${x} ${y}`);
    if (page !== "menu") return;
    label = `What to do with ${name}`;
    items = ["Expand", "Remove", "Copy"].map((what) => ({
      label: what,
      disabled: what === "Remove",
      onselect: () => events.push(`${what} ${name}`),
    }));
    at = point;
  }

  const menuOf = {
    node: {
      onnodecontextmenu: (node: GraphNode, point: MenuPoint) =>
        open(`node ${node.id}`, nodes.includes(node), point),
    },
    edge: {
      onedgecontextmenu: (edge: GraphEdge, point: MenuPoint) =>
        open(`edge ${edge.source}>${edge.target}`, edges.includes(edge), point),
    },
    background: {
      onbackgroundcontextmenu: (point: MenuPoint) =>
        open("background", true, point),
    },
  };
  const heard = {
    ...((all || page === "menu-node") && menuOf.node),
    ...((all || page === "menu-edge") && menuOf.edge),
    ...((all || page === "menu-background") && menuOf.background),
  };

  // After the graph has had them. The browser's own menu is then kept away, which would take the next events
  function oncontextmenu(event: Event): void {
    menus.push(event.defaultPrevented ? "kept" : "browser");
    event.preventDefault();
  }
  function onkeydown({ key, defaultPrevented }: KeyboardEvent): void {
    if (key === "ContextMenu" || key === "F10")
      menus.push(`${key} ${defaultPrevented ? "kept" : "browser"}`);
  }
</script>

<svelte:window {oncontextmenu} {onkeydown} />

<main>
  <h1>SvelteKG test site: context menu</h1>
  <button type="button" onclick={() => (there = false)}>
    Take the graph away
  </button>
  <label>Notes <input type="text" /></label>
  <GraphMenu {at} {items} {label} onclose={() => (at = undefined)} />
  {#if there}
    <GraphView
      {nodes}
      {edges}
      label="Menus"
      layout={isShort ? shortly : "grid"}
      graphStyle={{
        node: { size: isShort ? 6 : 20 },
        edge: { color: "#999999", width: 8 },
      }}
      nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
      onnodeclick={({ id }: GraphNode) => events.push(`click ${id}`)}
      onbackgroundclick={() => events.push("background click")}
      {...heard}
    />
  {/if}
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
  <ul aria-label="Browser's menus">
    {#each menus as menu, index (index)}
      <li>{menu}</li>
    {/each}
  </ul>
  <p class="tall">The end of the page is further down.</p>
</main>
