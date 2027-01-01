---
"@coding_doc/sveltekg": minor
---

A finger has room. A tap up to 22 pixels from the middle of a node chooses the nearest node, which makes a target of 44 pixels, and with `onedgeclick` a tap up to about 12 pixels beside a line chooses the line. Before, the finger had to meet both almost exactly. A node goes before its lines, but the middle of a line is always the line's, so that a short line between two nodes can be chosen too. Where a larger node is nearer than any line, the tap is on the background as before. A long press opens the menu of the node or the line in the same way, or that of the background where they have none. A finger that stays on a line near a node still opens the menu of the line in its middle, and elsewhere where nodes have no menu, also without `onedgeclick`. A finger that comes down beside a node and moves still moves the view. The mouse works as before.
