import type { SomeOf } from "./types.ts";

/**
 * What the modules hand back are the objects they were given, though they know them by the package's types only. So the
 * application's types hold for them.
 */
export const own = <Own>(given: unknown): Own => given as Own;

/** What an application may give to be asked of each node or edge */
export type Asks<Of, Answer> = ((of: Of) => Answer) | undefined;
/** The same for how it looks */
export type Styling<Of, Look> = Asks<Of, SomeOf<Look> | undefined>;
