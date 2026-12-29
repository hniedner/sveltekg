---
"@coding_doc/sveltekg": patch
---

Names no longer stay away after a change of size. When the drawing became smaller and then as large as before, as with its window, by a divider, or in a low pane when "Graph as text" was opened and closed, up to half of the names in a crowded graph could be missing until `relayout()` was called. Now the names are chosen anew for each size that stays, whatever room the last one had. While a drawing gets smaller its names stay in sight; until now about half of them went at the first pixel and came again once the size stayed.

What changes for you: after a change of size some more names than before stand at another side of their node, three to nine of a hundred in our trials. A size that comes back has its names where they were, unless something else has changed since they were chosen for it, as the graph, the font or `labels`: then they are chosen for what is there now. Over 150 nodes a view that quickly gets much smaller still has few names until those for its size are chosen. There, too, a small change of size after `fitNodes` can leave one of the names asked for cut at the edge: call it again then. An application that calls `relayout()` for this, as the guide of 0.3.0 showed, no longer needs to.
