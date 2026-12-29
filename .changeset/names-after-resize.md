---
"@coding_doc/sveltekg": patch
---

Names no longer stay away after a change of size. When the drawing became smaller and then as large as before, as with its window, by a divider, or in a low pane when "Graph as text" was opened and closed, up to half of the names in a crowded graph could be missing until `relayout()` was called. Now a size that comes back has the names it had, also in a graph that has grown.

What changes for you: an application that calls `relayout()` for this, as the guide of 0.3.0 showed, no longer needs to.
