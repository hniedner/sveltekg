<!--
@component
The overview map: the whole graph and the part in view. A child of {@link GraphView}; it takes no props.
-->
<script lang="ts">
  import { scaleOf } from "./scaled.js";
  import { untrack } from "svelte";
  import { on } from "svelte/events";
  import type { Drawing } from "./drawing-types.ts";
  import {
    isSame,
    isSameWay,
    paint,
    reachOf,
    wayOf,
    type Dot,
    type Way,
  } from "./minimap.js";
  import { getOver } from "./over.js";

  const { drawing, unseen, words } = getOver("GraphMinimap");

  let map = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let frame = $state<HTMLElement>();
  // What is painted, and how it lies in the map
  let dots: readonly Dot[] = [];
  let way: Way | undefined;
  let ratio = 0;
  // How it lies while the pointer holds it: else the place under that would run away
  let held: Way | undefined;

  // The graph and what is in view are both whole in the map
  function repaint(now: readonly Dot[], drawn: Drawing, isOther: boolean) {
    const { clientWidth: width, clientHeight: height } = map!;
    const all = [...reachOf(now), ...drawn.corners()];
    const next = held ?? wayOf(all, { width, height });
    if (!isOther && isSameWay(way, next) && isSame(now, dots)) return;
    [dots, way, ratio] = [now, next, window.devicePixelRatio];
    paint(canvas!, dots, way, { width, height });
  }

  // Whole pixels, or a line of one would be pale
  function put({ style }: HTMLElement, drawn: Drawing): void {
    const [from, to] = drawn.corners().map((corner) => way!.to(corner));
    style.left = `${Math.round(from.x)}px`;
    style.top = `${Math.round(from.y)}px`;
    style.width = `${Math.round(to.x) - Math.round(from.x)}px`;
    style.height = `${Math.round(to.y) - Math.round(from.y)}px`;
  }

  // After each frame of the drawing. It is painted where it is new, has another size, or the page is zoomed
  function follow(drawn: Drawing, isOther = false): void {
    const now = drawn.dots();
    repaint(now, drawn, isOther || ratio !== window.devicePixelRatio);
    frame!.hidden = now.length === 0;
    put(frame!, drawn);
  }

  $effect(() => {
    const drawn = drawing();
    if (!drawn || !map) return;
    // Untracked: the drawing may be drawn within an effect
    const leave = drawn.onDrawn(() => untrack(() => follow(drawn)));
    // Once at first, and for another size
    const observer = new ResizeObserver(() => follow(drawn, true));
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
    const { x, y } = scaleOf(map!);
    const at = {
      x: (clientX - left) / x - clientLeft,
      y: (clientY - top) / y - clientTop,
    };
    if (way && dots.length > 0) drawing()?.center(way.from(at));
  }

  // The pointer only, so it is no control: the keyboard goes from node to node, and pans and zooms the drawing
  function listen(element: HTMLElement): () => void {
    const ends = [
      on(element, "pointerdown", (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        element.setPointerCapture(event.pointerId);
        held = way;
        go(event);
      }),
      on(element, "pointermove", (event) => {
        if (element.hasPointerCapture(event.pointerId)) go(event);
      }),
      on(element, "lostpointercapture", () => (held = undefined)),
      // The focus stays where it is
      on(element, "mousedown", (event) => event.preventDefault()),
    ];
    return () => ends.forEach((end) => end());
  }
  $effect(() => map && listen(map));
</script>

<!-- In its place also while it is not to be seen: the names of the first picture keep out from under it -->
{#if drawing()}
  <div
    bind:this={map}
    class="skg-minimap"
    role="img"
    aria-label={words().overview}
    aria-hidden={unseen() || undefined}
  >
    <canvas bind:this={canvas} class="skg-minimap-dots"></canvas>
    <div bind:this={frame} class="skg-minimap-frame" hidden></div>
  </div>
{/if}
