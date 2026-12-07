import { describe, expect, it } from 'vitest';
import { ageParts, ANCHORS, daysBetween, daysLeft, estVisits, median, rankTrend, tierOf, visitsSpread } from '@/shared/stats';

const NOW = Date.UTC(2026, 0, 1);

describe('median', () => {
  it('odd / even / unsorted / empty', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(Number.isNaN(median([]))).toBe(true);
  });
  it('does not mutate input', () => {
    const a = [3, 1, 2];
    median(a);
    expect(a).toEqual([3, 1, 2]);
  });
});

describe('dates', () => {
  it('daysLeft rounds up and goes negative after expiry', () => {
    expect(daysLeft('2026-01-11T00:00:00Z', NOW)).toBe(10);
    expect(daysLeft('2026-01-01T01:00:00Z', NOW)).toBe(1);
    expect(daysLeft('2025-12-25T00:00:00Z', NOW)).toBe(-7);
  });
  it('daysBetween floors', () => {
    expect(daysBetween(NOW, NOW + 1.9 * 864e5)).toBe(1);
  });
  it('ageParts splits into years and months', () => {
    expect(ageParts('2020-01-01T00:00:00Z', NOW)).toEqual({ years: 6, months: 0 });
    expect(ageParts('2025-07-01T00:00:00Z', NOW)).toEqual({ years: 0, months: 6 });
  });
});

describe('popularity', () => {
  it('estVisits hits the anchors exactly', () => {
    for (const [rank, visits] of ANCHORS) expect(estVisits(rank)).toBeCloseTo(visits, -1);
  });
  it('estVisits is monotonic and clamps beyond the last anchor', () => {
    const ranks = [1, 5, 50, 500, 5e3, 5e4, 5e5, 1e6];
    const v = ranks.map(estVisits);
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeLessThan(v[i - 1]!);
    expect(estVisits(5e6)).toBe(ANCHORS.at(-1)![1]);
  });
  it('tier and spread', () => {
    expect([500, 5e3, 5e4, 5e5].map(tierOf)).toEqual([1e3, 1e4, 1e5, 1e6]);
    expect([5e3, 5e4, 5e5].map(visitsSpread)).toEqual([2, 3, 4]);
  });
  it('rankTrend needs 14 points; lower rank = rising', () => {
    expect(rankTrend(Array(13).fill(100))).toBeNull();
    expect(rankTrend([...Array(7).fill(200), ...Array(7).fill(100)])).toBe('up');
    expect(rankTrend([...Array(7).fill(100), ...Array(7).fill(200)])).toBe('down');
    expect(rankTrend(Array(14).fill(100))).toBe('flat');
  });
});
