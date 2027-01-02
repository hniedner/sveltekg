---
"@coding_doc/sveltekg": patch
---

**Boxes stand exactly under their text in every browser**

- Before: where a browser reads the places of nodes coarsely, as WebKit does on Linux, boxes, dots and lines stood up to some pixels beside their text in a graph that is thousands of pixels high, and moved a little when the graph changed.
- Now: they are read exactly everywhere.
