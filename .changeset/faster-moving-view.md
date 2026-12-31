---
"@coding_doc/sveltekg": patch
---

**Moving and zooming the view of a large graph**

- Before: Whenever the view began or ended to move or zoom, and when a node was hovered, the look of every node and line was worked out again, although none had changed. In a graph of thousands that took longer than a frame, so the picture could jerk.
- Now: That is left out. Turning the wheel in a graph of 5,000 nodes takes about a quarter less work when it is turned quickly, and a seventh less when slowly, and moving the view hands no node or line to the graphics card again. As before, a zoom styles the graph anew at a few steps on its way, since lines keep a width that can be seen.
- Who notices: Everybody who moves about in a graph of a thousand nodes or more.
- What to do: Nothing.
