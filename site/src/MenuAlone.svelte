<script lang="ts">
  import { onMount } from "svelte";
  import {
    GraphMenu,
    type GraphMenuItem,
    type MenuPoint,
  } from "@coding_doc/sveltekg";

  // The menu without a graph, synthetic data. The address says where its button opens it, by x and y in the window, and
  // how many items it has: ?case=menu-alone&x=10&y=20&items=40. With &long an item has a long label; with &cut it stands in
  // an element that cuts off what is in it and from whose corner fixed places are counted. With &later its items come only
  // when the page calls window.arrive(count). With &named the words of its items change in the step that opens it. The page lists what was chosen, that the menu was closed, and that its button was pressed.
  const asked = new URLSearchParams(location.search);
  const wanted: MenuPoint = {
    x: Number(asked.get("x") ?? 200),
    y: Number(asked.get("y") ?? 200),
  };
  const more = Number(asked.get("items") ?? 0);

  let at = $state.raw<MenuPoint>();
  const events = $state<string[]>([]);
  const item = (label: string, disabled?: boolean): GraphMenuItem => ({
    label,
    disabled,
    onselect: () => events.push(`chose ${label}`),
  });
  const known = [
    item("Expand"),
    // Alike but for the state
    item("Hide", true),
    item("Hide"),
    ...(asked.has("long")
      ? [
          item(
            `Copy the whole path from ${"one ancestor to the next, ".repeat(9)}`,
          ),
        ]
      : []),
    ...Array.from({ length: more }, (_, index) => item(`Go to ${index}`)),
  ];

  // Changed in place, as applications do
  const items = $state(asked.has("later") ? [item("Loading")] : known);
  const arrive = (count: number) =>
    items.splice(
      0,
      items.length,
      ...Array.from({ length: count }, (_, i) => item(`Go to ${i}`)),
    );
  onMount(() => void Object.assign(window, { arrive }));

  function open(): void {
    events.push("opened");
    if (asked.has("named"))
      items.forEach((one, i) => {
        items[i] = { ...one, label: `${one.label} what is under Heart` };
      });
    at = wanted;
  }
  function onclose(): void {
    events.push("closed");
    at = undefined;
  }
</script>

<main>
  <h1>SvelteKG test site: menu</h1>
  <button type="button" onclick={open}>Open the menu</button>
  <label>Notes <input type="text" /></label>
  <p>Text without a function</p>
  <div class={{ cut: asked.has("cut") }}>
    <GraphMenu {at} {items} {onclose} label="What to do" />
  </div>
  <p class="tall">The end of the page is further down.</p>
  <!-- Below what scrolls out of view, or the browser would scroll by what each entry adds -->
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
