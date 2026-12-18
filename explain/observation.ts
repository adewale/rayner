import { cloneJson, deepFreeze } from '../src/json.ts';

// Check a picture against fresh readings, independently of playback.
const checks = new WeakMap<object, number>();
export function recheckObservations(scene: object): void {
  checks.set(scene, (checks.get(scene) ?? 0) + 1);
}

// A selector owns one result. Sampling another frame or seeking backwards
// never requires replaying a history. Track top-level reads, including absent
// fields. Enumeration depends on the whole record, including key order.
export function observation<A, T>(scene: object, read: (input: A) => T): (input: A) => T {
  if (typeof read !== 'function') throw new TypeError('stage.observe(): supply a function');
  const copy = (value: unknown) => {
    const data = deepFreeze(cloneJson({ value }, 'stage.observe()', 'data'));
    if (!Object.hasOwn(data, 'value')) throw new TypeError('stage.observe(): expected JSON data');
    return data.value!;
  };
  let last: { check: number | undefined; matches: (input: unknown) => boolean; value: T } | undefined;
  return input => {
    const data = copy(input);
    const check = checks.get(scene);
    if (last && last.check === check && last.matches(data)) return last.value;
    let matches = (candidate: unknown) => JSON.stringify(data) === JSON.stringify(candidate);
    let source: unknown = data;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const fields = new Set<PropertyKey>();
      let all = false;
      source = new Proxy(data, {
        get(target, key) { fields.add(key); return Reflect.get(target, key); },
        has(target, key) { fields.add(key); return Reflect.has(target, key); },
        getOwnPropertyDescriptor(target, key) { fields.add(key); return Reflect.getOwnPropertyDescriptor(target, key); },
        ownKeys(target) { all = true; return Reflect.ownKeys(target); },
      });
      matches = candidate => {
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
        if (all) return JSON.stringify(data) === JSON.stringify(candidate);
        for (const key of fields) {
          if (Object.hasOwn(data, key) !== Object.hasOwn(candidate, key) ||
              JSON.stringify(Reflect.get(data, key)) !== JSON.stringify(Reflect.get(candidate, key))) return false;
        }
        return true;
      };
    }
    const value = copy(read(source as A)) as T;
    last = { check, matches, value };
    return value;
  };
}
