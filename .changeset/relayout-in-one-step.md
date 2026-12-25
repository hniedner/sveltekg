---
"@coding_doc/sveltekg": patch
---

`relayout()` in the same step in which the application gives the graph another size lays it out for that size, also where an effect of the application's own sets it after the graph's. Until now it could be laid out for the size it had before.
