/** Pure helpers shared by the Fenwick renderer and its tests. */

export const lowbit = (i: number): number => i & -i;

/** Binary string of i, left-padded with zeros to `bits` digits (not truncated). */
export const toBinary = (i: number, bits: number): string => i.toString(2).padStart(bits, '0');

/** Number of binary digits needed for 1..n. */
export const bitLength = (n: number): number => Math.max(1, n.toString(2).length);

/** The BIT cell i covers (i - lowbit(i), i]: the 1-based a-positions it sums. */
export function coverage(i: number): [number, number] {
  return [i - lowbit(i) + 1, i];
}
