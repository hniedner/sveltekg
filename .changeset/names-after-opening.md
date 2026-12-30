---
"@coding_doc/sveltekg": minor
---

**Names after a node is opened**

- Before: After nodes were added and `fitNodes` was called for them, as when a reader opens a node, some or all of the new nodes had no name although there was room.
- Now: They have their names wherever there is room. The same holds for names at the edge of the drawing or under its buttons: they come as soon as the view is a little closer than the whole graph.
- Who notices: Everybody who adds nodes to a graph and sends the view to them, or to nodes at its edge.
- What to do: Nothing. If you passed the new ids as `selected` only for their names, you can take that out.

**The place of `GraphMenu`**

- Before: A menu whose words changed in the step that opened it, as with the name of the node in them, could lie partly or wholly out of the window near its lower or right edge.
- Now: It stands inside the window, as with words that stay the same.
- Who notices: Pages with such a menu.
- What to do: Nothing.
