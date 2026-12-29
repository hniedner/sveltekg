---
"@coding_doc/sveltekg": minor
---

The look can follow the columns of your data, without a function: `graphStyle.nodeRules` and `edgeRules` are lists of rules, each with the name of a column in `by`, and either `values`, a style for each value, or `domain` and `range`, a scale from numbers to sizes, widths and colours. They go over the styles by type and under `nodeStyle` and `edgeStyle`. The guide has [an example](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#by-the-columns-of-your-data). `GraphLegend` lists each rule, under its `label` or the name of its column.

What changes for you: nothing without a rule. With one, the package reads the columns it names from your nodes and edges, and from their `data`, which until now it never read.
