// Pure numeric helpers: dates, medians, popularity estimates.

const DAY = 864e5;

export function median(a: readonly number[]): number {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Whole days until `iso` (rounded up; negative when already past). */
export const daysLeft = (iso: string, now = Date.now()): number => Math.ceil((new Date(iso).getTime() - now) / DAY);

export const daysBetween = (a: Date | number, b: Date | number): number =>
  Math.floor((+b - +a) / DAY);

/** Approximate age as whole years + remaining months. */
export function ageParts(from: string | Date, now: Date | number = Date.now()): { years: number; months: number } {
  const days = daysBetween(new Date(from), now);
  return { years: Math.floor(days / 365), months: Math.floor((days % 365) / 30) };
}

// ---------- popularity ----------

/**
 * [Tranco rank, visits/month] anchors for a log-log interpolation.
 * Rough starting values, not measured data — calibrate against sites with known traffic.
 */
export const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1, 5e10], [10, 1.5e9], [100, 3e8], [1e3, 8e7], [1e4, 1.5e7], [1e5, 2.5e6], [1e6, 3e5],
];

export function estVisits(rank: number): number {
  const L = Math.log10;
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [r1, v1] = ANCHORS[i]!;
    const [r2, v2] = ANCHORS[i + 1]!;
    if (rank <= r2) {
      const k = (L(Math.max(rank, 1)) - L(r1)) / (L(r2) - L(r1));
      return 10 ** (L(v1) + k * (L(v2) - L(v1)));
    }
  }
  return ANCHORS.at(-1)![1];
}

/** Uncertainty multiplier for the visit estimate: the worse the rank, the wider the range. */
export const visitsSpread = (rank: number): number => (rank <= 1e4 ? 2 : rank <= 1e5 ? 3 : 4);

/** Bucket the rank falls into: 1 000 / 10 000 / 100 000 / 1 000 000. */
export const tierOf = (rank: number): number =>
  rank <= 1e3 ? 1e3 : rank <= 1e4 ? 1e4 : rank <= 1e5 ? 1e5 : 1e6;

export type Trend = 'up' | 'down' | 'flat';

/** Compares the median of the first and last week. Needs ≥14 points; lower rank = better. */
export function rankTrend(ranks: readonly number[]): Trend | null {
  if (ranks.length < 14) return null;
  const ratio = median(ranks.slice(0, 7)) / median(ranks.slice(-7));
  return ratio > 1.25 ? 'up' : ratio < 0.8 ? 'down' : 'flat';
}
