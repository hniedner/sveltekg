// Records and settings as data from outside may be: a field that throws when it is read, or that answers once only.

/** The record with a field that throws whenever it is read */
export const throwsAt = <Of>(record: Of, field: string): Of =>
  Object.defineProperty({ ...(record as object) }, field, {
    enumerable: true,
    get() {
      throw new Error(`no ${field}`);
    },
  }) as Of;

/** The record with a field that is as it was when first read, and answers with `later` from then on */
export function onceAt<Of>(
  record: Of,
  field: string,
  later: () => unknown,
): Of {
  const first = (record as Record<string, unknown>)[field];
  let reads = 0;
  return Object.defineProperty({ ...(record as object) }, field, {
    enumerable: true,
    get: () => (reads++ === 0 ? first : later()),
  }) as Of;
}
