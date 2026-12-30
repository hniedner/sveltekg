---
"@coding_doc/sveltekg": minor
---

**`radial` in a narrow view**

- Before: Where all stands in one column, as on a phone, a parent of the middle stood among the children of the middle, and looked like one of them, if two or more other nodes hung on it alone.
- Now: It stands above the middle, with its other children below it and the lines that lead from one to the next.
- Who notices: Everybody who shows `radial` on a phone or in a narrow pane with a node in the middle that has siblings.
- What to do: Nothing.

**The whole graph and lines that bend**

- Before: Where a line bends further out than all nodes, as with several edges between two nodes at the edge of the graph or with `curved`, `fit()` and a picture of the whole graph cut it off.
- Now: There is room for it, so such a graph is shown a little smaller. Only lines that bend very far, as the outer ones of seven or more between two nodes at opposite ends of the graph, are still cut off.
- Who notices: Pages with such lines.
- What to do: Nothing.

**Zooming by the keyboard**

- Before: The keys `+` and `-` zoomed about the middle of the view, and the node that the keyboard was on could leave it. The mark of the focus stayed at the edge, over nothing.
- Now: The view goes with that node, so one can zoom in on it. Where the user has moved the view away from it, it stays there.
- Who notices: Everybody who works by keyboard.
- What to do: Nothing.

**`fitNodes` and a click**

- Before: After a click on the drawing the nodes that `fitNodes` had brought into view were no longer kept there when the drawing got another size.
- Now: They are, until the user moves the view, as the guide says.
- Who notices: Pages with `fitNodes` whose drawing changes its size.
- What to do: Nothing.

**Edge types that are numbers**

- Before: Where data had edges of the type 1 and then of the type `"1"`, or the other way round, `hierarchy` and `radial` kept the old ranks, and Enter in `GraphSearch` could choose the edge that had taken the place of the one that was found.
- Now: Both tell the two types apart.
- Who notices: Pages whose data mix numbers and texts as types.
- What to do: Nothing.
