---
"@coding_doc/sveltekg": patch
---

`force` lays out a small graph with very many edges soon: with more than 300 edges it no longer tries places for each node, which took minutes where 79 nodes were all joined to each other. In the graph as text a very long name stands in full in its node's own entry only, and in those of its neighbours its first 200 characters.
