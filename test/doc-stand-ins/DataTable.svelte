<!-- A STAND-IN for SvelteDT's DataTable: see sveltedt.ts -->
<script lang="ts" generics="Row">
  import type { DataTableColumn } from "./sveltedt.ts";

  const {
    rows,
    columns,
    getRowId,
    caption,
    regionLabel,
    selection,
    onselectrow,
    onselectpage,
    onpointrow,
    pointedRow,
  }: {
    rows: readonly Row[];
    columns: readonly DataTableColumn<Row>[];
    getRowId: (context: { readonly row: Row }) => string | number;
    caption: string;
    regionLabel: string;
    selection?: {
      isSelected: (context: { readonly row: Row }) => boolean;
      name: (context: { readonly row: Row }) => string;
    };
    onselectrow?: (event: {
      readonly rowId: string | number;
      readonly selected: boolean;
    }) => void;
    onselectpage?: (selected: boolean) => void;
    onpointrow?: (rowId: string | number | null) => void;
    pointedRow?: string | number | null | undefined;
  } = $props();
</script>

<section aria-label={regionLabel}>
  <table>
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th>
          <input
            type="checkbox"
            aria-label="All rows"
            checked={rows.every((row) => selection?.isSelected({ row }))}
            onchange={(event) => onselectpage?.(event.currentTarget.checked)}
          />
        </th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row (getRowId({ row }))}
        <tr
          aria-current={getRowId({ row }) === pointedRow}
          onpointerenter={() => onpointrow?.(getRowId({ row }))}
          onpointerleave={() => onpointrow?.(null)}
        >
          <td>
            <input
              type="checkbox"
              aria-label={selection?.name({ row })}
              checked={selection?.isSelected({ row })}
              onchange={(event) =>
                onselectrow?.({
                  rowId: getRowId({ row }),
                  selected: event.currentTarget.checked,
                })}
            />
          </td>
          {#each columns as column (column.id)}
            <td>{column.value({ row })}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</section>
