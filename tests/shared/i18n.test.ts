import { describe, expect, it } from 'vitest';
import { detectLang, fmt, getLang, hasKey, isLang, LANGS, setLang, t, type Msg, type MsgKey } from '@/shared/i18n';
import { en } from '@/shared/i18n/locales/en';
import { ru } from '@/shared/i18n/locales/ru';
import { uk } from '@/shared/i18n/locales/uk';

const LOCALES = { en, ru, uk } as Record<string, Record<string, Msg>>;
const placeholders = (m: Msg) =>
  [...new Set((typeof m === 'string' ? [m] : Object.values(m)).flatMap(s => [...s!.matchAll(/\{(\w+)\}/g)].map(x => x[1])))].sort();

describe('dictionaries', () => {
  it('every locale has exactly the English keys', () => {
    for (const [lang, dict] of Object.entries(LOCALES)) {
      expect(Object.keys(dict).sort(), lang).toEqual(Object.keys(en).sort());
    }
  });

  it('no empty strings; plurals always have "other"', () => {
    for (const [lang, dict] of Object.entries(LOCALES)) {
      for (const [k, m] of Object.entries(dict)) {
        if (typeof m === 'string') expect(m.trim(), `${lang}:${k}`).not.toBe('');
        else expect(m.other, `${lang}:${k}`).toBeTruthy();
      }
    }
  });

  it('translations use the same {placeholders} as English', () => {
    for (const [lang, dict] of Object.entries(LOCALES)) {
      for (const k of Object.keys(en) as MsgKey[]) {
        expect(placeholders(dict[k]!), `${lang}:${k}`).toEqual(placeholders(en[k]));
      }
    }
  });

  it('LANGS matches the dictionaries', () => {
    expect([...LANGS].sort()).toEqual(Object.keys(LOCALES).sort());
  });
});

describe('t()', () => {
  it('interpolates params and leaves unknown ones untouched', () => {
    expect(t('err.http', { status: 503 })).toBe('HTTP error 503');
    expect(t('err.http')).toBe('HTTP error {status}');
  });

  it('switches language', () => {
    setLang('ru');
    expect(getLang()).toBe('ru');
    expect(t('tab.search')).toBe('Поиск');
    setLang('uk');
    expect(t('tab.search')).toBe('Пошук');
  });

  it('picks plural forms by language rules', () => {
    expect(t('subs.daysLeft', { n: 1 })).toBe('1 day left');
    expect(t('subs.daysLeft', { n: 5 })).toBe('5 days left');
    setLang('ru');
    expect([1, 2, 5, 21, 22, 25, 11].map(n => t('subs.daysLeft', { n }))).toEqual([
      'остался 1 день', 'осталось 2 дня', 'осталось 5 дней', 'остался 21 день', 'осталось 22 дня', 'осталось 25 дней', 'осталось 11 дней',
    ]);
    setLang('uk');
    expect([1, 3, 7].map(n => t('br.cores', { n }))).toEqual(['1 ядро', '3 ядра', '7 ядер']);
  });

  it('hasKey guards unknown keys', () => {
    expect(hasKey('tab.myip')).toBe(true);
    expect(hasKey('nope')).toBe(false);
  });
});

describe('detectLang', () => {
  it('takes the first supported base language', () => {
    expect(detectLang(['de-DE', 'uk-UA', 'en'])).toBe('uk');
    expect(detectLang(['ru_RU'])).toBe('ru');
    expect(detectLang(['fr', 'de'])).toBe('en');
    expect(detectLang(undefined, 'ru')).toBe('ru');
  });
  it('isLang', () => {
    expect(isLang('uk')).toBe(true);
    expect(isLang('de')).toBe(false);
    expect(isLang(1)).toBe(false);
  });
});

describe('fmt', () => {
  it('formats dates per language and tolerates bad input', () => {
    expect(fmt.date('2026-03-05T12:00:00Z')).toBe('3/5/2026');
    setLang('ru');
    expect(fmt.date('2026-03-05T12:00:00Z')).toBe('05.03.2026');
    expect(fmt.date(null)).toBeNull();
    expect(fmt.date('garbage')).toBeNull();
  });
  it('formats numbers', () => {
    expect(fmt.number(1234567)).toBe('1,234,567');
    expect(fmt.compact(1_500_000)).toBe('1.5M');
    setLang('ru');
    expect(fmt.number(1234567)).toMatch(/^1\s234\s567$/);
  });
});
