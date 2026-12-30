---
"@coding_doc/sveltekg": minor
---

**Layouts are loaded when a graph first needs them**

- Before: Every page with a graph loaded all layouts with the drawing.
- Now: `force`, `hierarchy` and `radial` are loaded when a graph first needs one, so a page fetches 9 to 13 kB less (compressed), in more and smaller files. The first picture asks for its layout together with the drawing.
- Who notices: A first change to another layout takes a request: until the answer the last picture stays, busy, and `onlayout` is told once the new one is drawn. An application whose deployment removes the files of the last one: a page that is still open cannot load a layout it has not used, and keeps its picture.
- What to do: Nothing as a rule. Keep the files of the last deployment for a while, as for any part of an application that is loaded late.
