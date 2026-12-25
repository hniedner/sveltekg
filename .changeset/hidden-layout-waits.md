---
"@coding_doc/sveltekg": patch
---

A `force` layout waits while its graph is hidden, as by `display: none`, and goes on when it is shown. `toPng()` with `prefers-reduced-motion`, which waits for the end of such a layout, so waits until the graph is shown.
