// Some blocks of the guide are parts of a whole: they leave out what the text around them has said. What makes each one
// whole stands here, beside the block, which is taken as it is.
import { codeOf, edit } from "./doc-blocks.ts";

export const KEYS = {
  start: "README.md / Start / svelte 1",
  parts: "docs/guide.md / All parts together / svelte 1",
  installSh: "README.md / Start / sh 1",
  stylesheet: "docs/guide.md / Size, tokens and classes / js 1",
  pairs: "docs/guide.md / A colour for light and one for dark / svelte 1",
  words: "docs/guide.md / Types in words / svelte 1",
  notHolding: "docs/guide.md / A relation that does not hold / svelte 1",
  ways: "docs/guide.md / The way of a line / svelte 1",
  wayOfAll: "docs/guide.md / The way of a line / ts 1",
  boxes: "docs/guide.md / Boxes with their names inside / svelte 1",
  look: "docs/guide.md / Saving a look / svelte 1",
  rules: "docs/guide.md / By the columns of your data / svelte 1",
  properties: "docs/guide.md / By the properties of nodes and edges / svelte 1",
  ownLayout: "docs/guide.md / A layout of your own / svelte 1",
  open: "docs/guide.md / Opening nodes and other data / svelte 1",
  menu: "docs/guide.md / Parts / svelte 1",
  hiding: "docs/guide.md / Hiding types / svelte 1",
  edges: "docs/guide.md / A search for edges / svelte 1",
  table: "docs/guide.md / Beside a table / svelte 1",
  pointed: "docs/guide.md / Beside a table / svelte 2",
  lines: "docs/guide.md / Beside a table / svelte 3",
  around: "docs/guide.md / Methods / js 1",
  picture: "docs/guide.md / Methods / js 2",
  paneCss: "docs/guide.md / Size, tokens and classes / css 1",
  pane: "docs/guide.md / Size, tokens and classes / svelte 1",
  shortShaders: "docs/guide.md / What it costs / js 1",
  policy: "docs/guide.md / Content-security policy and server render / js 1",
} as const;

/** The table's example with what the next block adds: its script, and its attributes on the table and the graph */
export function pointedTable(): string {
  const part = codeOf(KEYS.pointed);
  const script = /<script lang="ts">\n([^]*?)<\/script>/.exec(part)![1];
  const table = /<DataTable\n([^]*?)\/>/.exec(part)![1];
  const graph = /<GraphView (.*) \/>/.exec(part)![1];
  let whole = edit(codeOf(KEYS.table), "</script>", `${script}</script>`);
  whole = edit(whole, "<DataTable\n", `<DataTable\n${table}`);
  return edit(whole, "<GraphView\n", `<GraphView\n  ${graph}\n`);
}

/** The pane has no script: the graph's data and the variable it binds are the application's */
export const paneExample = (): string => `<script lang="ts">
  import { GraphView, type GraphEdge, type GraphNode } from "@coding_doc/sveltekg";
  let { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();
  let graph = $state<GraphView>();
</script>

${codeOf(KEYS.pane)}`;

/** A style by itself */
export const styleExample =
  (): string => `import type { GraphStyle } from "@coding_doc/sveltekg";
${codeOf(KEYS.wayOfAll)}
export default graphStyle satisfies GraphStyle;
`;

const METHODS = `import type { GraphEdge, GraphView } from "@coding_doc/sveltekg";`;

/** `fitNodes` around a node: the graph, its edges and the node's id are the application's */
export const aroundExample = (): string => `${METHODS}
export default (graph: GraphView, edges: readonly GraphEdge[], id: string): void => {
${codeOf(KEYS.around)}};
`;

export const pictureExample = (): string => `${METHODS}
export default async (graph: GraphView): Promise<void> => {
${codeOf(KEYS.picture)}};
`;
