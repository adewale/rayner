import { having, type Having } from '../../../explain/index.ts';

/** Require the selected key. A dynamic choice reads one field, never all alternatives together. */
export function field<S extends object, K extends string & (S extends unknown ? keyof S : never)>(state: S, key: K) {
  return having(state, key)[key] as K extends unknown ? Having<S, K>[K] : never;
}
