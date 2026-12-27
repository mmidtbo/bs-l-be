export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

// export function statusSerah(
//   totalKg: number,
//   terkirimKg: number,
// ): "belum" | "sebagian" | "selesai" {
//   if (terkirimKg <= 0) return "belum";
//   if (terkirimKg + 0.005 >= totalKg) return "selesai";
//   return "sebagian";
// }
