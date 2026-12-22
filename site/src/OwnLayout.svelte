<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import {
    GraphView,
    type DataIssue,
    type GraphEdge,
    type GraphNode,
    type LayoutFunction,
    type LayoutOptions,
    type GraphPlace,
    type ResolvedLayout,
  } from "@coding_doc/sveltekg";

  // The pages about a layout of the application's own, synthetic data. ?case=own-sync answers at once, own-gaps too but
  // leaves out a node of the first graph, own-throws fails, and own-promise promises an answer, which a button gives.
  // The page lists each call of the function and what the component tells. Some nodes have a colour of their own, by
  // which the browser specs find them; no node has a label.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = {
    child: "#d00000",
    parent: "#0000d0",
    top: "#00a000",
    fourth: "#d000d0",
    added: "#00a0a0",
    lone: "#806040",
  };
  const node = (id: string): GraphNode => ({ id, label: "" });
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
  });
  // The corners hold the graph's box, so that all the rest stays in view as it grows
  const first = {
    nodes: ["corner", "opposite", "child", "parent", "top", "fourth"].map(node),
    edges: ["parent", "top", "fourth"].map((id) => link(id, "child")),
  };

  // Each larger graph has its nodes further apart
  function calm(count: number): Record<string, GraphPlace> {
    const more = count - first.nodes.length;
    return {
      corner: { x: 0, y: 0 },
      opposite: { x: 900, y: 300 },
      child: { x: 400, y: 120 },
      parent: { x: 560 + 40 * more, y: 120 + 20 * more },
      top: { x: 400 + 10 * more, y: 250 },
      fourth: { x: 250 - 35 * more, y: 200 },
      added: { x: 330, y: 30 },
      lone: { x: 470, y: 30 },
      late: { x: 540, y: 30 },
      latest: { x: 610, y: 30 },
    };
  }
  const turned = (count: number): Record<string, GraphPlace> => ({
    ...calm(count),
    child: { x: 400, y: 250 },
    parent: { x: 400, y: 120 },
    top: { x: 560, y: 250 },
    fourth: { x: 250, y: 60 },
  });

  type Data = Parameters<LayoutFunction>[0];
  type Shape = typeof calm;
  const answer = ({ nodes }: Data, shape: Shape) => {
    const { length } = nodes;
    const places = shape(length);
    // Each larger graph also stands elsewhere as a whole
    const placeOf = (id: string): GraphPlace => ({
      x: places[id].x + 5000 * length,
      y: places[id].y + 700 * length,
    });
    const left =
      page === "own-gaps" && length === first.nodes.length
        ? "fourth"
        : undefined;
    return new Map(
      nodes
        .filter(({ id }) => id !== left)
        .map(({ id }) => [id, placeOf(id)] as const),
    );
  };

  let calls = $state.raw<
    { says: string; answer: () => void; fail: () => void }[]
  >([]);
  // Untracked: the list is this page's own, and no state that a layout would read
  const call = (says: string, answer = () => {}, fail = () => {}) =>
    untrack(() => (calls = [...calls, { says, answer, fail }]));

  // State that the function reads
  let read = $state(1);

  const layoutOf =
    (shape: Shape): LayoutFunction =>
    (data, options) => {
      const says = `${data.nodes.length} nodes, ${JSON.stringify(options)}, read ${read}`;
      if (page !== "own-promise") call(says);
      if (page === "own-throws") throw new Error("no idea");
      if (page !== "own-promise") return answer(data, shape);
      return new Promise((resolve, reject) =>
        call(
          says,
          () => resolve(answer(data, shape)),
          () => reject(new Error("no idea")),
        ),
      );
    };
  const ownCalm = layoutOf(calm);
  const ownTurned = layoutOf(turned);

  let { nodes, edges } = $state.raw(first);
  let layout = $state.raw<LayoutFunction | "grid">(ownCalm);
  // Changed in place too, as a form that is bound to it does
  let layoutOptions = $state<{ direction?: LayoutOptions["direction"] }>();
  let hidden = $state<string>();
  let width = $state(2);
  let there = $state(true);
  let graph = $state<{
    relayout(): void;
    fit(): void;
    flyTo(id: string): void;
  }>();

  let heard = $state.raw<string[]>([]);
  let issues = $state.raw<string[]>([]);
  let atOnce = $state("");

  const inWords = (issue: DataIssue) => {
    if (issue.kind === "failed-layout")
      return `${issue.kind}: ${(issue.error as Error).message}`;
    if (issue.kind !== "unplaced-node") return issue.kind;
    const whose = nodes.includes(issue.node) ? "own" : "another";
    return `${issue.kind}: ${issue.node.id}, the page's ${whose} object`;
  };

  function grow(...ids: string[]): void {
    nodes = [...nodes, ...ids.map(node)];
    edges = [...edges, ...ids.map((id) => link(id, "child"))];
  }

  // Handed over as one object, all of whose props count as changed when one is
  const given = $derived({
    nodes,
    edges,
    label: "Own layout",
    layout,
    layoutOptions,
    onlayout: (now: ResolvedLayout | undefined) =>
      (heard = [...heard, now ?? "none of the package's"]),
    ondataissue: (issue: DataIssue) => (issues = [...issues, inWords(issue)]),
    showNode: ({ id }: GraphNode) => id !== hidden,
    graphStyle: { node: { size: 15 }, edge: { color: "#999999", width } },
    nodeStyle: ({ id }: GraphNode) => ({ color: COLOURS[id] }),
  });

  // What has been heard by the time each change is through, with nothing awaited in between
  function switchAtOnce(): void {
    const seen = (["grid", ownTurned] as const).map((next) => {
      flushSync(() => (layout = next));
      return heard.at(-1);
    });
    atOnce = seen.join(", ");
  }
</script>

<main>
  <h1>SvelteKG test site: a layout of the application's own</h1>
  <button type="button" onclick={() => (layout = ownTurned)}>
    Another function
  </button>
  <button type="button" onclick={switchAtOnce}>
    To the grid and to another function
  </button>
  <button type="button" onclick={() => grow("added", "lone")}>Grow</button>
  <button type="button" onclick={() => grow("late", "latest")}>
    Grow further
  </button>
  <button
    type="button"
    onclick={() => {
      nodes = nodes.map((one) => ({ ...one }));
      edges = edges.map((one) => ({ ...one }));
      layoutOptions = {};
    }}
  >
    The same in new objects
  </button>
  <button type="button" onclick={() => (layoutOptions = { direction: "LR" })}>
    Other options
  </button>
  <button type="button" onclick={() => (layoutOptions!.direction = "RL")}>
    Turn the options in place
  </button>
  <button type="button" onclick={() => (nodes = edges = [])}>Empty it</button>
  <button type="button" onclick={() => ({ nodes, edges } = first)}>
    The first graph
  </button>
  <button type="button" onclick={() => (hidden = "top")}>Hide the top</button>
  <button type="button" onclick={() => (width = 5)}>Wider edges</button>
  <button type="button" onclick={() => (read += 1)}>
    Change what the function reads
  </button>
  <button type="button" onclick={() => graph?.relayout()}>Lay out again</button>
  <button type="button" onclick={() => graph?.fit()}>Show it whole</button>
  <button type="button" onclick={() => graph?.flyTo("parent")}>
    Fly to the parent
  </button>
  <button type="button" onclick={() => (there = false)}>
    Take it off the page
  </button>
  {#each calls as { answer, fail }, index (index)}
    <button type="button" onclick={answer}>Answer {index + 1}</button>
    <button type="button" onclick={fail}>Fail {index + 1}</button>
  {/each}
  {#if there}
    <GraphView bind:this={graph} {...given} />
  {/if}
  <p>State: {read}</p>
  <p>At once: {atOnce}</p>
  <ul aria-label="Calls">
    {#each calls as { says }, index (index)}<li>{says}</li>{/each}
  </ul>
  <ul aria-label="Layouts heard">
    {#each heard as one, index (index)}<li>{one}</li>{/each}
  </ul>
  <ul aria-label="Issues heard">
    {#each issues as one, index (index)}<li>{one}</li>{/each}
  </ul>
</main>
