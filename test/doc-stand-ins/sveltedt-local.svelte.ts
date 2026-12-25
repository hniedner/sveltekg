// A STAND-IN for @coding_doc/sveltedt/local: see sveltedt.ts. The rows as they are given, up to the limit, read again
// when what `rows` reads changes.
import type { DataTableColumn } from "./sveltedt.ts";

export function createLocalSource<Row>(options: {
  readonly rows: () => readonly Row[];
  readonly columns: Readonly<Record<string, object>>;
  readonly tableColumns?: readonly DataTableColumn<Row>[];
  readonly locale: string;
  readonly query: { readonly limit: number };
}) {
  const { limit } = options.query;
  return {
    get table(): { rows: readonly Row[] } {
      return { rows: options.rows().slice(0, limit) };
    },
    get pager(): { offset: number; limit: number; total: number } | undefined {
      return { offset: 0, limit, total: options.rows().length };
    },
  };
}
