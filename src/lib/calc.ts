export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}
