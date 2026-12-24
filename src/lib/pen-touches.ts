// A pen for which the browser sends a finger's events too, right after its own, as those of tablets do. The drawing
// library hears both (sigma 4.1.2), so that one tap would be two clicks. Such a pen is a finger, whose taps may tremble
// and whose long press asks for a menu.

// How far apart a browser may have the two events of one touch, in pixels
const SAME = 2;

type Spot = Pick<PointerEvent, "clientX" | "clientY">;

export class PenTouches {
  readonly #letGo: (pen: PointerEvent) => void;
  #pen: PointerEvent | undefined;

  /** `letGo` is to end the press that the library has taken for the mouse's: it is told once more, as a finger's */
  constructor(letGo: (pen: PointerEvent) => void) {
    this.#letGo = letGo;
  }

  down(event: PointerEvent): void {
    this.#pen = event.pointerType === "pen" ? event : this.#pen;
  }

  up(): void {
    this.#pen = undefined;
  }

  /** Fingers come down, or what the browser sends as one. To be called before the library hears of it */
  touch({ changedTouches }: Pick<TouchEvent, "changedTouches">): void {
    const pen = this.#pen;
    const isPen = ({ clientX, clientY }: Spot) =>
      pen && Math.hypot(clientX - pen.clientX, clientY - pen.clientY) < SAME;
    if (!pen || !Array.from(changedTouches).some(isPen)) return;
    this.up();
    this.#letGo(pen);
  }
}
