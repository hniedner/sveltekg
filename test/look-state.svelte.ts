/** The value as an application holds it in Svelte's `$state`: behind proxies, all the way down */
export function asState<Value>(value: Value): Value {
  const held = $state(value);
  return held;
}
