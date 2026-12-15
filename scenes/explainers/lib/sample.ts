// Several pictures can read one physical sample. Keep only the most recent
// inputs, per scene. Pass every varying input and treat the result as immutable.
export function sample<A extends (number | string | boolean)[], T>(measure: (...args: A) => T) {
  let last: { args: A; value: T } | undefined;
  return (...args: A): T => {
    if (last && last.args.length === args.length && last.args.every((v, i) => Object.is(v, args[i]))) return last.value;
    const value = measure(...args);
    last = { args, value };
    return value;
  };
}
