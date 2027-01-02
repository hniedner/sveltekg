---
"@coding_doc/sveltekg": minor
---

**New: a drawing that is as high as its graph**

- `height="content"` on `GraphView` gives the drawing of a graph with boxes the height that all of it needs at 1:1. Before, an application had to reckon the height from its nodes, or the graph was shown smaller.
- `--skg-max-height` is the limit, 80 % of the window by default. A graph that needs more begins at its top, at 1:1 or as large as its width allows, and the user moves the view or has the button show the whole.
- The height follows the graph as it changes. Without the prop, and for a graph without a box, all is as before.
