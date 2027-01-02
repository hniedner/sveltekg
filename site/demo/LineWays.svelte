<script lang="ts">
  // The four ways of a line in one drawing: the same small graph four times, each with another `path` in the style of its
  // type of edges. The application places the boxes by their sizes, in as many columns as there is room for
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type LayoutFunction,
    type LinePath,
  } from "@coding_doc/sveltekg";

  const WAYS: LinePath[] = ["straight", "curved", "horizontal", "vertical"];
  const MADE = ["Bread", "Flour", "Porridge"];

  const nodes: GraphNode[] = WAYS.flatMap((way) => [
    { id: way, label: `path: "${way}"`, type: "title" },
    { id: `${way} Mill`, label: "Mill", type: "from" },
    ...MADE.map((name) => ({ id: `${way} ${name}`, label: name, type: "to" })),
  ]);
  const edges: GraphEdge[] = WAYS.flatMap((way) =>
    MADE.map((name) => ({
      source: `${way} Mill`,
      target: `${way} ${name}`,
      type: way,
    })),
  );

  const line = { light: "#475569", dark: "#cbd5e1" };
  const graphStyle: GraphStyle = {
    nodeTypes: {
      title: {
        ...{ color: "#00000000", borderWidth: 0 },
        box: {
          maxWidth: 220,
          textColor: { light: "#111827", dark: "#f9fafb" },
        },
      },
      from: { color: "#1d4ed8", box: {} },
      to: {
        ...{ color: { light: "#ffffff", dark: "#1f2937" }, borderWidth: 1.5 },
        ...{ borderColor: line, box: {} },
      },
    },
    edge: { color: line, width: 1.5 },
    edgeTypes: Object.fromEntries(WAYS.map((way) => [way, { path: way }])),
  };

  // Of one of the four, with its title
  const [WIDE, HIGH] = [255, 270];
  // So far apart that a curved line to one box keeps off the one beside it
  const ROWS = [45, 115, 185];
  const ACROSS = [34, 112, 202];

  const layout: LayoutFunction = (_data, _options, { sizeOf, view }) => {
    const places: [string, { x: number; y: number }][] = [];
    const columns = [4, 2, 1].find((n) => n * WIDE <= view.width) ?? 1;
    WAYS.forEach((way, i) => {
      const left = (i % columns) * WIDE;
      const top = -Math.floor(i / columns) * HIGH;
      // By the left end, or by the middle
      const put = (id: string, x: number, y: number, isMiddle = false) => {
        const half = isMiddle ? 0 : sizeOf(id).width / 2;
        places.push([id, { x: left + x + half, y: top - y }]);
      };
      put(way, 0, 0);
      if (way === "vertical") {
        put(`${way} Mill`, 112, ROWS[0], true);
        MADE.forEach((name, k) =>
          put(`${way} ${name}`, ACROSS[k], ROWS[2], true),
        );
      } else {
        put(`${way} Mill`, 0, ROWS[1]);
        MADE.forEach((name, k) => put(`${way} ${name}`, 130, ROWS[k]));
      }
    });
    return new Map(places);
  };
</script>

<div class="lines">
  <GraphView
    {nodes}
    {edges}
    label="Four ways of a line"
    {graphStyle}
    {layout}
    controls={false}
    gestures="shared"
    draggable
  />
</div>
