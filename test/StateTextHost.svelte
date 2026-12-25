<script lang="ts">
  import GraphText from "../src/lib/GraphText.svelte";
  import { DEFAULT_MESSAGES } from "../src/lib/messages.ts";

  // An application that holds its nodes in a deep state, each of them a thing that Svelte follows
  const { count }: { count: number } = $props();
  const many = (name: string) =>
    Array.from({ length: count }, (_, i) => ({
      id: `${name}${i}`,
      label: `${i}`,
    }));
  let nodes = $state(many("a"));
  export const replace = () => (nodes = many("b"));
</script>

<GraphText
  data={{ nodes, edges: [] }}
  words={DEFAULT_MESSAGES}
  edgeLabels={undefined}
  typed={false}
  selected={undefined}
  onclick={() => undefined}
  onmenu={undefined}
  asked={true}
  onask={() => undefined}
  alone={true}
/>
