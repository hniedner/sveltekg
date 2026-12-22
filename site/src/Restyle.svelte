<script lang="ts">
  import {
    GraphView,
    type DataIssue,
    type GraphNode,
    type GraphStyle,
  } from "@coding_doc/sveltekg";

  // A graph whose styles the application changes, with data that has one of each issue. Synthetic data.
  const heart = $state({ id: "heart", label: "" });
  const nodes: GraphNode[] = [heart, { id: "heart", label: "Second heart" }];
  const edges = [{ source: "heart", target: "missing" }];

  let graphStyle = $state<GraphStyle>({
    // The border's colour cannot be read
    node: { color: "#d00000", size: 30, borderColor: "black" },
  });
  let picked = $state<string>();
  let elsewhere = $state(0);
  const issues = $state<string[]>([]);

  // Plain variables: counting in a callback is no change of state
  let calls = 0;
  let marked = 0;
  let since = $state<number>();

  function counted(): void {
    calls += 1;
  }
</script>

<main>
  <h1>SvelteKG test site: restyling</h1>
  <button
    type="button"
    onclick={() => (graphStyle = { node: { color: "#0000d0", size: 30 } })}
  >
    Change the graph's style
  </button>
  <button type="button" onclick={() => (picked = "#00a000")}>
    Change the callback's answer
  </button>
  <button type="button" onclick={() => (elsewhere += 1)}>
    Change something else
  </button>
  <button type="button" onclick={() => (heart.label = "A longer name")}>
    Change a label in place
  </button>
  <button type="button" onclick={() => (marked = calls)}>
    Mark the style calls
  </button>
  <button type="button" onclick={() => (since = calls - marked)}>
    Count the style calls
  </button>
  <p>Changed elsewhere: <output aria-label="Elsewhere">{elsewhere}</output></p>
  <p>Style calls: <output aria-label="Style calls">{since}</output></p>
  <!-- Inline arrows, as an application writes them -->
  <GraphView
    {nodes}
    {edges}
    label="Restyled"
    controls={false}
    {graphStyle}
    nodeStyle={() => {
      counted();
      return { color: picked };
    }}
    ondataissue={(issue: DataIssue) => issues.push(issue.kind)}
  />
  <ul aria-label="Data issues">
    {#each issues as issue, index (index)}
      <li>{issue}</li>
    {/each}
  </ul>
</main>
