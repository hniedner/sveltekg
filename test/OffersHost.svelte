<script lang="ts">
  import { GraphLayoutChooser, type GraphLayout } from "../src/lib/index.ts";

  // An application whose layout stays while it offers others
  const { onchoose }: { onchoose: (layout: GraphLayout) => void } = $props();
  let layouts = $state<GraphLayout[]>(["grid", "force"]);

  export const replace = () => (layouts = ["force", "grid"]);
  export const turn = () => layouts.reverse();
</script>

<GraphLayoutChooser {layouts} layout="force" {onchoose} />
