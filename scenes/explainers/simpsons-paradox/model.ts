// Fictional shooting records. One block contains ten attempts.
export function record(short: number, near: number, far: number) {
  if (![short, near, far].every(n => Number.isInteger(n) && n >= 0 && n <= 10))
    throw new RangeError('Use whole counts from zero to ten');
  const long = 10 - short;
  return { short, long, near, far, made: short * near + long * far };
}

export function shots(a: number, b: number) {
  return { A: record(a, 9, 3), B: record(b, 8, 2) };
}
export type Scores = ReturnType<typeof shots>;
