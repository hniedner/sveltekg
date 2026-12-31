---
"@coding_doc/sveltekg": patch
---

**Moving and zooming the view of a large graph**

- Before: At each turn of the wheel, and when the view was moved or a node hovered, the look of every node and line was worked out again, although none had changed. In a graph of thousands that took longer than a frame, so the picture jerked, most of all on a phone.
- Now: Only what looks different is worked out. Zooming a graph of 5,000 nodes takes the processor about a third of the time it took.
- Who notices: Everybody who moves about in a graph of a thousand nodes or more.
- What to do: Nothing.
