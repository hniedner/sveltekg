<!--
@component
The overview map: the whole graph and the part in view. A child of {@link GraphView}; it takes no props.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { on } from "svelte/events";
  import type { Drawing } from "./drawing-types.ts";
  import { isSame, paint, wayOf, type Dot, type Way } from "./minimap.js";
  import { getOver } from "./over.js";

  const { drawing, words } = getOver("GraphMinimap");

  let map = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let frame = $state<HTMLElement>();
  // What is painted, and how it lies in the map
  let dots: readonly Dot[] = [];
  let way: Way | undefined;
  let ratio = 0;

  function repaint(now: readonly Dot[]): void {
    const { clientWidth: width, clientHeight: height } = map!;
    dots = now;
    ratio = window.devicePixelRatio;
    way = wayOf(dots, { width, height });
    paint(canvas!, dots, way, { width, height });
  }

  // Whole pixels, or a line of one would be pale. It is cut off by the map
  function put({ style }: HTMLElement, drawn: Drawing): void {
    const [from, to] = drawn.corners().map((corner) => way!.to(corner));
    style.left = `${Math.round(from.x)}px`;
    style.top = `${Math.round(from.y)}px`;
    style.width = `${Math.round(to.x) - Math.round(from.x)}px`;
    style.height = `${Math.round(to.y) - Math.round(from.y)}px`;
  }

  // After each frame of the drawing: the dots only where one is another, or the page is zoomed
  function follow(drawn: Drawing): void {
    const now = drawn.dots();
    frame!.hidden = now.length === 0;
    if (!isSame(now, dots) || ratio !== window.devicePixelRatio) repaint(now);
    if (now.length > 0) put(frame!, drawn);
  }

  $effect(() => {
    const drawn = drawing();
    if (!drawn || !map) return;
    // Untracked: the drawing may be drawn within an effect
    const leave = drawn.onDrawn(() => untrack(() => follow(drawn)));
    // Once at first, and for another size
    const observer = new ResizeObserver(() => {
      repaint(drawn.dots());
      follow(drawn);
    });
    observer.observe(map);
    return () => {
      leave();
      observer.disconnect();
      dots = [];
    };
  });

  function go({ clientX, clientY }: PointerEvent): void {
    const { left, top } = map!.getBoundingClientRect();
    const { clientLeft, clientTop } = map!;
    const at = { x: clientX - left - clientLeft, y: clientY - top - clientTop };
    if (way && dots.length > 0) drawing()?.center(way.from(at));
  }

  // The pointer only, so it is no control: the keyboard goes from node to node, and pans and zooms the drawing
  function listen(element: HTMLElement): () => void {
    const ends = [
      on(element, "pointerdown", (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        element.setPointerCapture(event.pointerId);
        go(event);
      }),
      on(element, "pointermove", (event) => {
        if (element.hasPointerCapture(event.pointerId)) go(event);
      }),
      // The focus stays where it is
      on(element, "mousedown", (event) => event.preventDefault()),
    ];
    return () => ends.forEach((end) => end());
  }
  $effect(() => map && listen(map));
</script>

{#if drawing()}
  <div
    bind:this={map}
    class="skg-minimap"
    role="img"
    aria-label={words().overview}
  >
    <canvas bind:this={canvas} class="skg-minimap-dots"></canvas>
    <div bind:this={frame} class="skg-minimap-frame" hidden></div>
  </div>
{/if}
