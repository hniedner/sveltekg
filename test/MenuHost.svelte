<script lang="ts">
  import {
    GraphMenu,
    type GraphMenuItem,
    type MenuPoint,
  } from "../src/lib/index.ts";

  // An application that has the menu's place in its own state, and changes its items in place while the menu is open
  const {
    start,
    labels,
    onselect = () => undefined,
  }: { start: MenuPoint; labels: string[]; onselect?: () => void } = $props();
  const first = () => ({
    at: start,
    items: labels.map((label) => ({ label, onselect })),
  });
  let at = $state<MenuPoint | undefined>(first().at);
  export const items: GraphMenuItem[] = $state(first().items);
</script>

<GraphMenu {at} {items} label="Heart" onclose={() => (at = undefined)} />
