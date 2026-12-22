/**
 * What the modules hand back are the objects they were given, though they know them by the package's types only. So the
 * application's types hold for them.
 */
export const own = <Own>(given: unknown): Own => given as Own;
