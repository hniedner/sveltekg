---
"@coding_doc/sveltekg": patch
---

In a `hierarchy`, nodes that come under a parent which is drawn already stand in the order of the data as long as no lines have to cross for it, also among those that were there before. Until now they were put into the middle of the others, or before all of them, as when a reader opened the rest of a long list. Nodes that were there keep their order among themselves.

One case is left: on a phone, where all boxes stand in one column, a new box that brings nodes of its own can still stand before one that comes earlier in the data. `relayout()` puts it in its place.
