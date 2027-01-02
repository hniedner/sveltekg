---
"@coding_doc/sveltekg": minor
---

**The picture of a whole graph of boxes can be read**

- Before: `toPng({ whole: true })` gave a picture as large as the drawing on the page. A tall graph with boxes was made small to fit into it, and its names could not be read or were left out.
- Now: The picture of a graph with boxes has all of it at 1:1, whatever the size of the drawing, with 30 pixels free around it. `scale` is still the picture's pixels to one of the page, 2 by default. Where the browser or the graphics card cannot make so large a picture, it gets the largest scale that they can make, and a development build says so once. If not even a scale of 0.5 is possible, it is refused with the same `Error` as other pictures that are too large.
- Who notices: Applications that call `toPng({ whole: true })` for graphs with `box` in `graphStyle.nodeTypes`. These pictures have another size than before: larger for a tall or wide graph, smaller for a small one. A very large graph, as one of several hundred boxes below each other, can now be refused. Graphs without a box, and pictures without `whole`, are as before.
- What to do: Nothing as a rule. If you place the picture where the drawing's size is expected, give the image a size of its own. For very large graphs, handle the `Error`, for example by asking again with a `scale` below 0.5.
