---
"@coding_doc/sveltekg": minor
---

**Layouts are loaded when a graph first needs them**

- Before: Every page with a graph loaded all layouts with the drawing.
- Now: `force`, `hierarchy` and `radial` are loaded when a graph first needs one, so a page fetches 8 to 12 kB less (compressed), in more and smaller files. The first picture asks for its layout together with the drawing.
- Who notices: A first change to another layout takes a request. Until the answer the graph is busy: its data, filters and styles are drawn at once in the layout that drew last, what is asked of the view waits, and `onlayout` is told once the new layout is drawn. An application whose deployment removes the files of the last one: a page that is still open cannot load a layout it has not used. It goes on in the layout it has, and asks again for another layout, other options or `relayout()`.
- What to do: Nothing as a rule. Keep the files of the last deployment for a while, as for any part of an application that is loaded late.
