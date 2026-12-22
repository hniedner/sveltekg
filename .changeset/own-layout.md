---
"@coding_doc/sveltekg": minor
---

`layout` takes a function of the application's own, which answers or promises where each node stands (`LayoutFunction`,
`GraphPlace`). `onlayout` hears undefined for it. A node it gives no place, and a layout that fails, are told to `ondataissue`.
