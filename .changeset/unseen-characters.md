---
"@coding_doc/sveltekg": minor
---

`GraphSearch` and `findNodes` pass over characters that show nothing, as a soft hyphen or a zero-width space in a label copied from a web page: "cardiovascular" now finds such a label too.
