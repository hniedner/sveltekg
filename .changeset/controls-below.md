---
"@coding_doc/sveltekg": minor
---

`controls="below"` puts the buttons to zoom and to show the whole graph in a line under the drawing, where they cover no node and no name. A saved look takes it too.

What changes for you: nothing without it. In TypeScript `controls` of `GraphView` and of a `GraphLook` is now `boolean | "below"`: who reads it out of a look as a boolean gets a type error. A value that is none of `true`, `false` and `"below"` now counts as `true`; until now `0` or an empty text took the buttons away.
