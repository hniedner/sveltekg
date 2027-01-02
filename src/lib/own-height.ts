// How styles.css reads --skg-height and --skg-max-height, which it says by `@property`: in a shadow root's stylesheet that rule does nothing.
const OWN: readonly PropertyDefinition[] = [
  {
    name: "--skg-own-share",
    syntax: "<percentage> | auto",
    inherits: true,
    initialValue: "auto",
  },
  {
    name: "--skg-own-length",
    syntax: "<length>",
    inherits: false,
    initialValue: "384px",
  },
  {
    name: "--skg-own-most",
    syntax: "<length>",
    inherits: false,
    initialValue: "0px",
  },
];

/** To be called with an element of the graph: in a shadow root it has the page know the properties, once */
export function knowHeights(element: Element): void {
  if (element.getRootNode() === element.ownerDocument) return;
  for (const one of OWN)
    try {
      CSS.registerProperty(one);
    } catch {
      // It is known already
    }
}
