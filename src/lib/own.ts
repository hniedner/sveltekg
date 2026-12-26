/**
 * The modules read records that are made of the application's objects (data.ts), and the application gets its own objects
 * back: they lead there.
 */
const origins = new WeakMap<object, object>();

/** Has a record lead to the object it is made of */
export function ownedBy<Made extends object>(made: Made, own: object): Made {
  origins.set(made, own);
  return made;
}

/**
 * The application's own object that a record is made of; anything else is what it is. The modules know it by the package's
 * types only, so the application's types hold for it
 */
export const own = <Own>(given: unknown): Own =>
  (origins.get(given as object) ?? given) as Own;

type Hears<Of, More extends unknown[], Answer> =
  ((of: Of, ...more: More) => Answer) | undefined;

/** A function of the application's, which gets its own object where the modules hand over the record of it */
export const forOwn = <Of, More extends unknown[], Answer>(
  heard: Hears<never, More, Answer>,
): Hears<Of, More, Answer> =>
  heard && ((of, ...more) => heard(own<never>(of), ...more));
