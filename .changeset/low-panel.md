---
"@coding_doc/sveltekg": patch
---

A graph that is flown to a node while its panel slides open, at the moment when the drawing is 60 pixels high, no longer stays empty for good. On a slow machine a graph in a panel that slides open is laid out for the size at which the panel stops, and no longer for one on its way.
