// A page may show an element at another scale, by `zoom` or a transform. What the pointer says is in the window's pixels.
type Place = { x: number; y: number };

/** The window's pixels to one of the element's own */
export function scaleOf(element: HTMLElement): Place {
  const { width, height } = element.getBoundingClientRect();
  const { offsetWidth, offsetHeight } = element;
  return { x: width / offsetWidth || 1, y: height / offsetHeight || 1 };
}

interface Captor {
  prependListener(name: never, listener: (event: never) => void): unknown;
}

/** The part of the drawing library that is read here */
interface Hears {
  getContainer(): HTMLElement;
  getMouseCaptor(): Captor;
  getTouchCaptor(): Captor;
}

const MOUSE = [
  ...["mousedown", "mousemove", "mousemovebody", "mouseup", "wheel"],
  ...["click", "rightClick", "doubleClick", "mouseenter", "mouseleave"],
];
const FINGERS = ["touchdown", "touchmove", "touchup", "tap", "doubletap"];

/** Sigma takes the window's pixels for the element's (4.1.2): its places are mended before it hears of them */
export function mendPlaces(sigma: Hears): void {
  const mend = (...places: Place[]) => {
    const { x, y } = scaleOf(sigma.getContainer());
    for (const place of places) {
      place.x /= x;
      place.y /= y;
    }
  };
  const [mouse, fingers] = [sigma.getMouseCaptor(), sigma.getTouchCaptor()];
  for (const name of MOUSE)
    mouse.prependListener(name as never, (place: Place) => mend(place));
  for (const name of FINGERS)
    fingers.prependListener(
      name as never,
      ({ touches, previousTouches }: Record<string, Place[]>) =>
        mend(...touches, ...previousTouches),
    );
}
