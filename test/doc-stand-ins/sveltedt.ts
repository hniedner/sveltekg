// A STAND-IN for @coding_doc/sveltedt, a package of its own that this one does not depend on: of its table and pager
// only what the guide's examples give them, with the types of SvelteDT 1.4. A row has a box, a row pointed at is
// marked, and the head has one box for the rows of the page.
export { default as DataTable } from "./DataTable.svelte";
export { default as Pagination } from "./Pagination.svelte";

export interface DataTableColumn<Row> {
  readonly id: string;
  readonly label: string;
  readonly value: (context: { readonly row: Row }) => string;
}
