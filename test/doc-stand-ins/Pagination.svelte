<!-- A STAND-IN for SvelteDT's Pagination: see sveltedt.ts -->
<script lang="ts">
  const {
    label,
    offset,
    limit,
    total,
  }: { label: string; offset: number; limit: number; total: number } = $props();
</script>

<nav aria-label={label}>
  {offset + 1} to {Math.min(offset + limit, total)} of {total}
</nav>
