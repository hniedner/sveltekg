<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphStyle,
    type LineKind,
  } from "@coding_doc/sveltekg";

  interface Props {
    /** How wide the lines are */
    width: number;
  }
  const { width }: Props = $props();

  // Lines with gaps and without, each in a colour of its own, synthetic data. They lie as this page's own layout says
  const PAIRS = ["solid", "dashed", "dotted", "bent"] as const;
  const COLOURS = {
    solid: "#d00000",
    dashed: "#00a000",
    dotted: "#0000d0",
    bent: "#d000d0",
    loop: "#806000",
  };
  const ends = PAIRS.flatMap((name) => [`${name} from`, `${name} to`]);
  const nodes = [...ends, "loop"].map((id) => ({ id, label: "" }));
  const edges: GraphEdge[] = [
    ...PAIRS.map((type) => ({
      source: `${type} from`,
      target: `${type} to`,
      type,
    })),
    { source: "loop", target: "loop", type: "loop" },
  ];
  const layout = () =>
    new Map(
      nodes.map(({ id }, i) => [
        id,
        { x: 300 * (i % 2), y: -50 * Math.floor(i / 2) },
      ]),
    );

  let isOn = $state(false);
  const line = (kind: LineKind): LineKind => (isOn ? kind : "solid");
  const graphStyle = $derived<GraphStyle>({
    node: { color: "#808080", size: 6 },
    edge: { width },
    edgeTypes: {
      solid: { color: COLOURS.solid },
      dashed: { color: COLOURS.dashed, line: line("dashed") },
      dotted: { color: COLOURS.dotted, line: line("dotted") },
      bent: { color: COLOURS.bent, line: line("dashed"), curved: true },
      loop: { color: COLOURS.loop, line: line("dashed") },
    },
  });
</script>

<main>
  <h1>SvelteKG test site: dashes</h1>
  <button type="button" onclick={() => (isOn = !isOn)}>Dashes</button>
  <GraphView
    {nodes}
    {edges}
    label="Dashes"
    controls={false}
    {layout}
    {graphStyle}
  />
</main>
