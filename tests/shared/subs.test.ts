import { describe, expect, it, vi } from 'vitest';
import { parseRdap, type DomainSnapshot } from '@/shared/api/rdap';
import { errorText } from '@/shared/errors';
import {
  addSub, checkSub, diffSnap, effectiveExpiry, getSub, getSubs, isHot, MAX_CHANGES, MIN_INTERVAL, patchSub,
  removeSub, sortByExpiry, splitInterval, subDaysLeft, subKey, toMinutes, type Subscription,
} from '@/shared/subs';
import { mockFetch, Reply, urls } from '../helpers/fetch';
import { rdapFixture } from '../helpers/fixtures';

const NOW = Date.UTC(2026, 0, 1);
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  domain: 'example.com', intervalMin: 1440, manualExpires: null, addedAt: 0, lastCheck: 0, ...over,
});
const snap = (over: Partial<DomainSnapshot> = {}): DomainSnapshot => ({
  created: null, expires: '2030-01-01T00:00:00Z', changed: null, registrar: 'R1', status: ['ok'], ns: ['a.ns'], ...over,
});

describe('intervals', () => {
  it('converts units and enforces the minimum', () => {
    expect(toMinutes(2, 'h')).toBe(120);
    expect(toMinutes('1', 'd')).toBe(1440);
    expect(toMinutes(1, 'min')).toBe(MIN_INTERVAL);
    expect(toMinutes('abc', 'h')).toBe(MIN_INTERVAL);
  });
  it('splits minutes into the largest whole unit', () => {
    expect(splitInterval(2880)).toEqual([2, 'd']);
    expect(splitInterval(180)).toEqual([3, 'h']);
    expect(splitInterval(45)).toEqual([45, 'min']);
  });
});

describe('expiry helpers', () => {
  it('prefers RDAP expiry over the manual date', () => {
    expect(effectiveExpiry({ expires: '2030-01-01', manualExpires: '2029-01-01' })).toBe('2030-01-01');
    expect(effectiveExpiry({ expires: null, manualExpires: '2029-01-01' })).toBe('2029-01-01');
    expect(effectiveExpiry({ manualExpires: null })).toBeNull();
  });
  it('isHot / subDaysLeft / sortByExpiry', () => {
    const soon = sub({ domain: 'soon.com', expires: '2026-01-11T00:00:00Z' });
    const late = sub({ domain: 'late.com', expires: '2027-01-01T00:00:00Z' });
    const none = sub({ domain: 'none.com' });
    expect(subDaysLeft(soon, NOW)).toBe(10);
    expect(subDaysLeft(none, NOW)).toBeNull();
    expect(isHot(soon, 30, NOW)).toBe(true);
    expect(isHot(late, 30, NOW)).toBe(false);
    expect(sortByExpiry([none, late, soon], NOW).map(s => s.domain)).toEqual(['soon.com', 'late.com', 'none.com']);
  });
});

describe('diffSnap', () => {
  it('no changes → empty', () => expect(diffSnap(snap(), snap())).toEqual([]));

  it('detects renewal, registrar, status and NS changes', () => {
    const d = diffSnap(snap(), snap({ expires: '2031-01-01T00:00:00Z', registrar: 'R2', status: ['hold'], ns: ['b.ns'] }), 5);
    expect(d).toEqual([
      { t: 5, kind: 'expires', from: '2030-01-01T00:00:00Z', to: '2031-01-01T00:00:00Z', renewed: true },
      { t: 5, kind: 'registrar', from: 'R1', to: 'R2' },
      { t: 5, kind: 'status', to: 'hold' },
      { t: 5, kind: 'ns', to: 'b.ns' },
    ]);
  });

  it('same instant in another ISO format is not a change; shortening is not a renewal', () => {
    expect(diffSnap(snap(), snap({ expires: '2030-01-01T00:00:00.000Z' }))).toEqual([]);
    expect(diffSnap(snap(), snap({ expires: '2029-01-01T00:00:00Z' }))[0]).toMatchObject({ renewed: false });
  });
});

describe('storage operations', () => {
  it('getSubs ignores non-subscription keys; patch/remove', async () => {
    await chrome.storage.local.set({ [subKey('a.com')]: sub({ domain: 'a.com' }), settings: {}, 'cache:x': {} });
    expect((await getSubs()).map(s => s.domain)).toEqual(['a.com']);
    await patchSub('a.com', { intervalMin: 60 });
    expect((await getSub('a.com'))?.intervalMin).toBe(60);
    await patchSub('missing.com', { intervalMin: 60 });
    expect(await getSub('missing.com')).toBeUndefined();
    await removeSub('a.com');
    expect(await getSubs()).toEqual([]);
  });
});

describe('addSub', () => {
  it('normalizes to the registered domain and runs the first check', async () => {
    mockFetch([
      ['tranco', { ranks: [{ date: '2026-01-01', rank: 1500 }] }],
      [/rdap\.org\/domain\/example\.com$/, rdapFixture({ expires: '2030-05-01T00:00:00Z' })],
    ]);
    const d = await addSub('https://www.shop.example.com/x', 1, '');
    expect(d).toBe('example.com');
    const s = (await getSub('example.com'))!;
    expect(s).toMatchObject({ intervalMin: MIN_INTERVAL, manualExpires: null, expires: '2030-05-01T00:00:00Z', rank: 1500, error: null });
    expect(s.lastCheck).toBeGreaterThan(0);
  });

  it('keeps the typed domain when the zone has no RDAP', async () => {
    mockFetch([]);
    expect(await addSub('site.ua', 60, '2027-01-01')).toBe('site.ua');
    const s = (await getSub('site.ua'))!;
    expect(s.manualExpires).toBe('2027-01-01');
    expect(errorText(s.error)).toBe('RDAP is not available for this zone');
  });

  it('rejects invalid and duplicate domains', async () => {
    mockFetch([]);
    await expect(addSub('localhost', 60)).rejects.toMatchObject({ key: 'err.badDomain' });
    await addSub('dup.com', 60);
    await expect(addSub('DUP.com', 60)).rejects.toMatchObject({ key: 'err.duplicate' });
  });
});

describe('checkSub', () => {
  it('records structured changes, newest first, capped', async () => {
    const old = Array.from({ length: MAX_CHANGES }, (_, i) => ({ t: i, text: 'legacy ' + i }));
    await chrome.storage.local.set({ [subKey('example.com')]: sub({ snap: parseRdap(rdapFixture({ registrar: 'Old' })), changes: old, rankAt: Date.now() }) });
    mockFetch([[/\/domain\/example\.com$/, rdapFixture({ registrar: 'New' })]]);
    await checkSub('example.com');
    const s = (await getSub('example.com'))!;
    expect(s.changes).toHaveLength(MAX_CHANGES);
    expect(s.changes![0]).toMatchObject({ kind: 'registrar', from: 'Old', to: 'New' });
    expect(s.registrar).toBe('New');
  });

  it('keeps previous data when RDAP fails', async () => {
    await chrome.storage.local.set({ [subKey('example.com')]: sub({ expires: '2030-01-01', registrar: 'Keep', rankAt: Date.now() }) });
    mockFetch([['rdap', new Reply(503)]]);
    await checkSub('example.com');
    const s = (await getSub('example.com'))!;
    expect(s.expires).toBe('2030-01-01');
    expect(s.registrar).toBe('Keep');
    expect(s.error).toBeTruthy();
  });

  it('refreshes the Tranco rank at most every 12 h', async () => {
    await chrome.storage.local.set({ [subKey('example.com')]: sub({ rankAt: Date.now() - 1000 }) });
    const spy = mockFetch([['rdap', rdapFixture()], ['tranco', { ranks: [] }]]);
    await checkSub('example.com');
    expect(urls(spy).some(u => u.includes('tranco'))).toBe(false);
  });

  it('does not resurrect a subscription removed mid-check', async () => {
    await chrome.storage.local.set({ [subKey('example.com')]: sub() });
    // The user deletes the subscription while the RDAP request is in flight.
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (u.includes('rdap')) await removeSub('example.com');
      return new Response(JSON.stringify(rdapFixture()));
    }));
    await checkSub('example.com');
    expect(await getSub('example.com')).toBeUndefined();
  });

  it('is a no-op for unknown domains', async () => {
    const spy = mockFetch([]);
    await checkSub('nope.com');
    expect(spy).not.toHaveBeenCalled();
  });
});
