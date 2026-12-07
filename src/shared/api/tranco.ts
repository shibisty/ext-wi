import { getJSON } from '../net';
import { median } from '../stats';

export interface RankPoint {
  date: string;
  rank: number;
}

interface TrancoResponse {
  ranks?: Array<{ date: string; rank: number | null }>;
}

/** Daily Tranco ranks, oldest first. Empty array = outside the top 1M. */
export async function trancoRanks(domain: string): Promise<RankPoint[]> {
  const j = await getJSON<TrancoResponse>('https://tranco-list.eu/api/ranks/domain/' + encodeURIComponent(domain));
  return (j.ranks ?? [])
    .filter((r): r is RankPoint => r.rank != null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Median rank, or null when the domain is outside the top 1M. */
export function medianRank(series: readonly RankPoint[]): number | null {
  return series.length ? Math.round(median(series.map(r => r.rank))) : null;
}
