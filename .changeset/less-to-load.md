---
"@coding_doc/sveltekg": patch
---

A page loads up to 1 kB less (compressed). In `GraphView` a `layout`, `draggable` or `controls` that is `null` now takes its default, as `undefined` does; before, `null` as the layout drew nothing, and the other two were off.
