---
"@coding_doc/sveltekg": minor
---

**The picture of a whole graph of boxes can be read**

- Before: `toPng({ whole: true })` gave a picture as large as the drawing on the page. A tall graph with boxes was made small to fit into it, and its names could not be read or were left out.
- Now: The picture of a graph with boxes has all of it at 1:1, whatever the size of the drawing, with 30 pixels free around it. `scale` is still the picture's pixels to one of the page, 2 by default. A picture has at most about 33 million pixels, or fewer where the browser or the graphics card cannot make so many. Where the graph needs more, the picture gets the largest scale that fits, and a development build says so once. In the picture of a very large graph the names may then still be too small to read.
- Who notices: Applications that call `toPng({ whole: true })` for graphs with `box` in `graphStyle.nodeTypes`. These pictures have another size than before: larger for a tall or wide graph, smaller for a small one. Graphs without a box, and pictures without `whole`, are as before.
- What to do: Nothing as a rule. If you place the picture where the drawing's size is expected, give the image a size of its own.
