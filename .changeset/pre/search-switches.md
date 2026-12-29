---
"@coding_doc/sveltekg": minor
---

`GraphSearch` can offer two switches: with `switches` the user has the checkboxes "Exact", which finds only what is the query as a whole, and "Case sensitive", which finds only what has its capital and small letters and its accents. Both are off at first, and without the prop nothing changes.

What changes for you: `messages` of `GraphSearch` have two new words, `exact` and `caseSensitive`. Who gives only some words has the English ones for them. Who builds a whole `GraphSearchMessages` gets a type error until both are there.
