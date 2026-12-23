<script lang="ts">
  import { GraphMenu, type GraphMenuProps } from "../src/lib/index.ts";

  // An application that spreads the menu's props, of which each change then says that all have changed
  const itemsOf = (...labels: string[]) =>
    labels.map((label) => ({ label, onselect: () => undefined }));
  let props = $state.raw<GraphMenuProps>({
    at: { x: 1, y: 2 },
    items: itemsOf("Expand", "Copy", "Cut"),
    label: "Heart",
    onclose: () => undefined,
  });
  export function add(label: string): void {
    props = { ...props, items: [...props.items, ...itemsOf(label)] };
  }
</script>

<GraphMenu {...props} />
