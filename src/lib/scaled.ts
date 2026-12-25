// A page may show an element at another scale, by `zoom` or a transform. What the pointer says is in the window's pixels.
interface Spot {
  x: number;
  y: number;
}

// As the browser has it, whatever the element itself answers by now
const boxOf = (element: HTMLElement): DOMRect =>
  Element.prototype.getBoundingClientRect.call(element);

/** The window's pixels to one of the element's own */
export function scaleOf(element: HTMLElement): Readonly<Spot> {
  const { width, height } = boxOf(element);
  const { offsetWidth, offsetHeight } = element;
  return { x: width / offsetWidth || 1, y: height / offsetHeight || 1 };
}

/** The part of the drawing library that is read here */
interface Hears {
  getMouseCaptor(): { readonly container: HTMLElement };
  getTouchCaptor(): {
    prependListener(
      name: never,
      listener: (event: Readonly<Record<string, Spot[]>>) => void,
    ): unknown;
  };
  on(name: "kill", listener: () => void): unknown;
}

const EVENTS = [
  ...["pointerdown", "pointermove", "pointerup", "pointercancel"],
  ...["pointerenter", "pointerleave", "wheel", "click", "dblclick"],
  ...["contextmenu", "touchstart", "touchmove", "touchend", "touchcancel"],
];
const FINGERS = ["touchdown", "touchmove", "touchup", "tap", "doubletap"];

// Of several fingers the first, or the one that has just been lifted
const spotOf = (event: Event): Spot => {
  const { touches, changedTouches } = event as TouchEvent;
  const { clientX, clientY } =
    touches?.[0] ?? changedTouches?.[0] ?? (event as MouseEvent);
  return { x: clientX, y: clientY };
};

/**
 * Sigma takes a place in the window less that of its element for one in the element (4.1.2), and asks for the latter with
 * each event. It is told that it is where this comes true
 */
export function mendPlaces(sigma: Hears): void {
  // As wide as sigma takes the drawing for, which itself may be so by a fraction more or less
  const { container: layer } = sigma.getMouseCaptor();
  let at: Spot = { x: 0, y: 0 };
  // Where that is in the element's own pixels
  const own = (): Spot => {
    const [{ left, top }, { x, y }] = [boxOf(layer), scaleOf(layer)];
    return { x: (at.x - left) / x, y: (at.y - top) / y };
  };
  layer.getBoundingClientRect = () => {
    const [{ x, y }, { width, height }] = [own(), boxOf(layer)];
    return new DOMRect(at.x - x, at.y - y, width, height);
  };
  // Of the other fingers it is so but for the scale between them and the first
  const mend = (places: Spot[]) => {
    const [first, scale] = [own(), scaleOf(layer)];
    for (const place of places) {
      place.x = first.x + (place.x - first.x) / scale.x;
      place.y = first.y + (place.y - first.y) / scale.y;
    }
  };
  for (const name of FINGERS)
    sigma
      .getTouchCaptor()
      .prependListener(name as never, ({ touches, previousTouches }) =>
        mend([...touches, ...previousTouches]),
      );
  const until = new AbortController();
  const first = { capture: true, signal: until.signal };
  for (const name of EVENTS)
    window.addEventListener(name, (event) => (at = spotOf(event)), first);
  sigma.on("kill", () => until.abort());
}
