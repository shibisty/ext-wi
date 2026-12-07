import { describe, expect, it } from 'vitest';
import { BADGE_ALARM, overdue, planAlarms } from '@/background/alarms';
import { computeBadge, SETUP_COLOR } from '@/background/badge';
import { setLang } from '@/shared/i18n';
import type { Subscription } from '@/shared/subs';

const NOW = Date.UTC(2026, 0, 1);
const sub = (domain: string, expires: string | null, over: Partial<Subscription> = {}): Subscription => ({
  domain, intervalMin: 60, manualExpires: null, addedAt: 0, lastCheck: 0, expires, ...over,
});

describe('computeBadge', () => {
  it('empty when nothing is close to expiry', () => {
    expect(computeBadge([sub('a.com', '2027-01-01T00:00:00Z'), sub('b.com', null)], 30, NOW)).toEqual({ text: '', title: 'WHOIS Lookup', color: '#dc2626' });
  });

  it('counts hot domains, soonest first, including manual dates and expired ones', () => {
    const b = computeBadge(
      [
        sub('later.com', '2026-01-21T00:00:00Z'),
        sub('gone.com', '2025-12-20T00:00:00Z'),
        sub('manual.ua', null, { manualExpires: '2026-01-03' }),
        sub('far.com', '2028-01-01T00:00:00Z'),
      ],
      30,
      NOW,
    );
    expect(b.text).toBe('3');
    expect(b.title.split('\n')).toEqual(['Expiring soon:', 'gone.com — expired', 'manual.ua — 2 days', 'later.com — 20 days']);
  });

  it('shows NEW until the popup is first opened, but expiry alerts win', () => {
    expect(computeBadge([], 30, NOW, true)).toMatchObject({ text: 'NEW', color: SETUP_COLOR });
    expect(computeBadge([sub('a.com', '2026-01-02T00:00:00Z')], 30, NOW, true)).toMatchObject({ text: '1', color: '#dc2626' });
  });

  it('is localized', () => {
    setLang('ru');
    expect(computeBadge([sub('a.ru', '2026-01-06T00:00:00Z')], 30, NOW).title).toBe('Скоро истекают:\na.ru — 5 дн.');
  });
});

describe('planAlarms', () => {
  it('creates missing alarms, updates changed periods, clears orphans, keeps the badge alarm', () => {
    const plan = planAlarms(
      [{ domain: 'keep.com', intervalMin: 60 }, { domain: 'changed.com', intervalMin: 30 }, { domain: 'new.com', intervalMin: 1440 }],
      [
        { name: 'sub:keep.com', periodInMinutes: 60 },
        { name: 'sub:changed.com', periodInMinutes: 60 },
        { name: 'sub:removed.com', periodInMinutes: 60 },
        { name: 'unrelated', periodInMinutes: 5 },
      ],
    );
    expect(plan.clear).toEqual(['sub:removed.com']);
    expect(plan.create).toEqual([
      { name: 'sub:changed.com', periodInMinutes: 30 },
      { name: 'sub:new.com', periodInMinutes: 1440 },
      { name: BADGE_ALARM, periodInMinutes: 60 },
    ]);
  });

  it('does not recreate an existing badge alarm', () => {
    expect(planAlarms([], [{ name: BADGE_ALARM, periodInMinutes: 60 }])).toEqual({ clear: [], create: [] });
  });
});

describe('overdue', () => {
  it('selects subscriptions whose interval has passed since the last check', () => {
    const subs = [
      sub('due.com', null, { lastCheck: NOW - 61 * 60e3 }),
      sub('fresh.com', null, { lastCheck: NOW - 10 * 60e3 }),
      sub('never.com', null, { lastCheck: 0 }),
    ];
    expect(overdue(subs, NOW).map(s => s.domain)).toEqual(['due.com', 'never.com']);
  });
});
