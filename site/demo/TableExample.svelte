<script lang="ts">
  // A graph beside a plain HTML table of the same records. Neither knows the other: what is selected is held here, by the
  // application, and given to both
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";
  import { graphStyle } from "./look.ts";

  // Made up for this page: each part and what it is a part of
  const PARTS: [string, string][] = [
    ["Frame", "Bicycle"],
    ["Front wheel", "Bicycle"],
    ["Rear wheel", "Bicycle"],
    ["Drive", "Bicycle"],
    ["Saddle", "Frame"],
    ["Handlebar", "Frame"],
    ["Pedals", "Drive"],
    ["Chain", "Drive"],
  ];
  const nodes: GraphNode[] = [
    { id: "Bicycle", label: "Bicycle", type: "system" },
    ...PARTS.map(([part]) => ({ id: part, label: part, type: "part" })),
  ];
  const edges: GraphEdge[] = PARTS.map(([source, target]) => ({
    source,
    target,
    type: "part of",
  }));

  let selected = $state<string[]>([]);

  function toggle(id: string): void {
    selected = selected.includes(id)
      ? selected.filter((one) => one !== id)
      : [...selected, id];
  }
</script>

<div class="beside">
  <table>
    <caption>Parts of a bicycle</caption>
    <thead>
      <tr><th scope="col">Name</th><th scope="col">Part of</th></tr>
    </thead>
    <tbody>
      {#each PARTS as [part, whole] (part)}
        <tr class={{ chosen: selected.includes(part) }}>
          <th scope="row">
            <label>
              <input
                type="checkbox"
                checked={selected.includes(part)}
                onchange={() => toggle(part)}
              />
              {part}
            </label>
          </th>
          <td>{whole}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="small">
    <GraphView
      label="Bicycle"
      {nodes}
      {edges}
      {graphStyle}
      {selected}
      layout="hierarchy"
      layoutOptions={{ direction: "RL" }}
      gestures="shared"
      onnodeclick={(node: GraphNode) => toggle(node.id)}
    />
  </div>
</div>
