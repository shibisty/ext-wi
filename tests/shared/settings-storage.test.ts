import { describe, expect, it, vi } from 'vitest';
import { AppError, errorText, toStoredError } from '@/shared/errors';
import { setLang } from '@/shared/i18n';
import {
  a11yFromSystem, DEFAULT_A11Y, DEFAULT_SETTINGS, getOnboarding, getSettings, resolveLang, sanitizeSettings, saveA11y,
  saveSettings, setOnboarding,
} from '@/shared/settings';
import { cached, CACHE_PREFIX, dropCache, pruneCache } from '@/shared/storage';

describe('settings', () => {
  it('sanitizes garbage and keeps valid values', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ warnDays: '0', theme: 'pink', lang: 'de' })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ warnDays: '14', theme: 'dark', lang: 'uk' })).toEqual({ warnDays: 14, theme: 'dark', lang: 'uk', a11y: DEFAULT_A11Y });
    expect(sanitizeSettings({ a11y: { fontSize: 'huge', highContrast: 'yes', reduceMotion: true } }).a11y).toEqual({ ...DEFAULT_A11Y, reduceMotion: true });
  });

  it('reads v1 settings ({ warnDays } only)', async () => {
    await chrome.storage.local.set({ settings: { warnDays: 7 } });
    expect(await getSettings()).toEqual({ warnDays: 7, theme: 'auto', lang: 'auto', a11y: DEFAULT_A11Y });
  });

  it('saveSettings merges patches', async () => {
    await saveSettings({ theme: 'light' });
    await saveSettings({ lang: 'ru' });
    expect(await getSettings()).toEqual({ warnDays: 30, theme: 'light', lang: 'ru', a11y: DEFAULT_A11Y });
  });

  it('saveA11y merges into the nested object', async () => {
    await saveA11y({ fontSize: 'large' });
    await saveA11y({ highContrast: true });
    expect((await getSettings()).a11y).toEqual({ ...DEFAULT_A11Y, fontSize: 'large', highContrast: true });
  });

  it('concurrent saves do not overwrite each other', async () => {
    await Promise.all([saveA11y({ highContrast: true }), saveA11y({ fontSize: 'xlarge' }), saveSettings({ theme: 'dark' })]);
    const s = await getSettings();
    expect(s.theme).toBe('dark');
    expect(s.a11y).toMatchObject({ highContrast: true, fontSize: 'xlarge' });
  });

  it('a11yFromSystem follows OS contrast and motion preferences', () => {
    const on = (list: string[]) => (q: string) => list.includes(q);
    expect(a11yFromSystem(on([]))).toEqual(DEFAULT_A11Y);
    expect(a11yFromSystem(on(['(prefers-reduced-motion: reduce)', '(forced-colors: active)']))).toEqual({
      ...DEFAULT_A11Y, reduceMotion: true, highContrast: true,
    });
  });

  it('onboarding state defaults to done for existing installs', async () => {
    expect(await getOnboarding()).toBe('done');
    await setOnboarding('pending');
    expect(await getOnboarding()).toBe('pending');
    await chrome.storage.local.set({ onboarding: 'garbage' });
    expect(await getOnboarding()).toBe('done');
  });

  it('resolveLang', () => {
    expect(resolveLang('auto', ['uk-UA'])).toBe('uk');
    expect(resolveLang('auto', ['ja'])).toBe('en');
    expect(resolveLang('ru', ['uk-UA'])).toBe('ru');
  });
});

describe('cache', () => {
  it('returns the cached value within TTL and refetches after', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const fn = vi.fn(async () => 'v' + fn.mock.calls.length);
    expect(await cached('k', fn, 1000)).toBe('v1');
    expect(await cached('k', fn, 1000)).toBe('v1');
    vi.setSystemTime(1_002_000);
    expect(await cached('k', fn, 1000)).toBe('v2');
    await dropCache('k');
    expect(await cached('k', fn, 1000)).toBe('v3');
  });

  it('survives storage failures', async () => {
    chrome.storage.local.get = () => Promise.reject(new Error('quota'));
    chrome.storage.local.set = () => Promise.reject(new Error('quota'));
    expect(await cached('k', async () => 42)).toBe(42);
  });

  it('pruneCache removes stale entries and v1 leftovers only', async () => {
    const now = 10 * 3600e3 * 10;
    await chrome.storage.local.set({
      [CACHE_PREFIX + 'fresh']: { t: now - 1000, v: 1 },
      [CACHE_PREFIX + 'old']: { t: 0, v: 1 },
      myip: { t: now, v: {} },
      'tranco:example.com': { t: now, v: {} },
      'sub:example.com': { domain: 'example.com' },
      settings: {},
    });
    const removed = await pruneCache(3600e3, now);
    expect(removed.sort()).toEqual([CACHE_PREFIX + 'old', 'myip', 'tranco:example.com']);
    expect([...chromeMock.store.keys()].sort()).toEqual([CACHE_PREFIX + 'fresh', 'settings', 'sub:example.com']);
  });
});

describe('errors', () => {
  it('stores AppErrors as keys and renders them in the current language', () => {
    const stored = toStoredError(new AppError('err.http', { status: 404 }));
    expect(stored).toEqual({ key: 'err.http', params: { status: 404 } });
    setLang('uk');
    expect(errorText(stored)).toBe('Помилка HTTP 404');
  });
  it('handles plain errors, legacy strings and unknown keys', () => {
    expect(toStoredError(new Error('boom'))).toEqual({ message: 'boom' });
    expect(errorText('Старый текст')).toBe('Старый текст');
    expect(errorText({ key: 'bogus', message: 'fallback' })).toBe('fallback');
  });
});
