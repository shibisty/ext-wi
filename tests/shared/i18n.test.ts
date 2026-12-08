import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  detectLang, dictionary, fmt, getLang, hasKey, INVARIANT_KEYS, isLang, LANG_NAMES, langDir, LANGS, loadLang,
  localeFolder, matchLang, preloadAll, setLang, t, type Lang, type Msg, type MsgKey, type Plural,
} from '@/shared/i18n';
import en from '@/shared/i18n/locales/en.json';

const DIR = 'src/shared/i18n/locales';
const EN = en as Record<string, Msg>;
const invariant = new Set<string>(INVARIANT_KEYS);
const placeholders = (m: Msg) =>
  [...new Set((typeof m === 'string' ? [m] : Object.values(m)).flatMap(s => [...s!.matchAll(/\{(\w+)\}/g)].map(x => x[1])))].sort();

/** Strings that may legitimately be identical to English in other languages. */
const MAY_MATCH_ENGLISH = new Set([
  'br.mbps', 'br.memory', 'pop.visitsRange', 'link.arin', 'domain.title', 'change.registrar', 'pop.tierValue', 'settings.version',
]);
const ENGLISH_VARIANTS = new Set<Lang>(['en', 'en-GB']);

beforeAll(() => preloadAll());

describe('locale files', () => {
  it('one file per language (en_US is an alias of en)', () => {
    const files = readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
    expect(files).toEqual(LANGS.map(localeFolder).sort());
    expect(LANGS).toHaveLength(53);
  });

  it.each(LANGS)('%s: complete, no unknown keys, types match English', lang => {
    const d = dictionary(lang)!;
    expect(d, lang).toBeDefined();
    const missing = Object.keys(EN).filter(k => !invariant.has(k) && !(k in d));
    const unknown = Object.keys(d).filter(k => !(k in EN));
    expect(missing, `${lang} missing`).toEqual([]);
    expect(unknown, `${lang} unknown`).toEqual([]);
    for (const [k, m] of Object.entries(d)) {
      if (typeof EN[k] === 'string') expect(typeof m, `${lang}:${k}`).toBe('string');
    }
  });

  it.each(LANGS)('%s: same {placeholders} as English, no empty or padded text', lang => {
    for (const [k, m] of Object.entries(dictionary(lang)!)) {
      expect(placeholders(m), `${lang}:${k}`).toEqual(placeholders(EN[k]!));
      for (const s of typeof m === 'string' ? [m] : Object.values(m)) {
        expect(s!.trim(), `${lang}:${k}`).not.toBe('');
        if (!/^ /.test(String(typeof EN[k] === 'string' ? EN[k] : ''))) expect(s, `${lang}:${k}`).toBe(s!.trim());
      }
    }
  });

  it.each(LANGS)('%s: plural messages cover every form the language uses', lang => {
    const rules = new Intl.PluralRules(lang);
    const used = new Set(Array.from({ length: 201 }, (_, n) => rules.select(n)));
    for (const [k, m] of Object.entries(dictionary(lang)!)) {
      if (typeof m === 'string') continue;
      const forms = Object.keys(m);
      expect(forms, `${lang}:${k}`).toContain('other');
      if (forms.length === 1) continue; // one invariant form (e.g. an abbreviation) is fine
      for (const cat of used) expect((m as Plural)[cat as keyof Plural], `${lang}:${k} needs "${cat}"`).toBeTruthy();
    }
  });

  it.each(LANGS.filter(l => !ENGLISH_VARIANTS.has(l)))('%s: nothing left in English', lang => {
    const d = dictionary(lang)!;
    const same = Object.keys(d).filter(k => {
      const v = d[k]!;
      return !MAY_MATCH_ENGLISH.has(k) && typeof v === 'string' && v === EN[k] && v.length > 12;
    });
    expect(same, lang).toEqual([]);
  });

  // Catches look-alike letters from another alphabet (e.g. Cyrillic "а" inside a Lithuanian word).
  const LATIN_SCRIPT = new Set<Lang>([
    'ca', 'cs', 'da', 'de', 'en', 'en-GB', 'es', 'es-419', 'et', 'fi', 'fil', 'fr', 'hr', 'hu', 'id', 'it', 'lt', 'lv', 'ms',
    'nl', 'no', 'pl', 'pt-BR', 'pt-PT', 'ro', 'sk', 'sl', 'sv', 'sw', 'tr', 'vi',
  ]);
  it.each([...LATIN_SCRIPT])('%s: no Cyrillic or Greek letters in a Latin-script language', lang => {
    const text = JSON.stringify(dictionary(lang));
    expect(text.match(/[\u0370-\u03FF\u0400-\u04FF]+/g), lang).toBeNull();
  });
  it.each(['ru', 'uk', 'bg', 'sr'] as Lang[])('%s: no Latin look-alikes inside Cyrillic words', lang => {
    const text = JSON.stringify(dictionary(lang));
    expect(text.match(/[\u0400-\u04FF][a-zA-Z]|[a-zA-Z][\u0400-\u04FF]/g), lang).toBeNull();
  });

  it.each(LANGS)('%s: store description fits the 132-character limit', lang => {
    const desc = dictionary(lang)!['meta.description'] as string;
    expect([...desc].length, lang).toBeLessThanOrEqual(132);
  });

  it('every language has a native name; RTL set', () => {
    for (const l of LANGS) expect(LANG_NAMES[l]).toBeTruthy();
    expect(LANGS.filter(l => langDir(l) === 'rtl')).toEqual(['ar', 'fa', 'he']);
  });

  it('variants extend their base language', async () => {
    const gb = JSON.parse(readFileSync(`${DIR}/en_GB.json`, 'utf8'));
    expect(gb['@extends']).toBe('en');
    expect(dictionary('en-GB')!['a11y.highContrastHint']).toMatch(/colours/);
    expect(dictionary('en-GB')!['tab.myip']).toBe('My IP');
    const latam = JSON.parse(readFileSync(`${DIR}/es_419.json`, 'utf8'));
    expect(latam['@extends']).toBe('es');
  });
});

describe('t()', () => {
  it('interpolates params and leaves unknown ones untouched', () => {
    expect(t('err.http', { status: 503 })).toBe('HTTP error 503');
    expect(t('err.http')).toBe('HTTP error {status}');
  });

  it('switches language; invariant keys fall back to English', () => {
    setLang('ru');
    expect(getLang()).toBe('ru');
    expect(t('tab.search')).toBe('Поиск');
    expect(t('domain.dnssec')).toBe('DNSSEC');
    setLang('uk');
    expect(t('tab.search')).toBe('Пошук');
    setLang('de');
    expect(t('tab.search')).not.toBe('Lookup');
  });

  it('a language that is not loaded yet shows English', async () => {
    const { setLang: set, t: tr } = await import('@/shared/i18n');
    set('en');
    expect(tr('tab.myip')).toBe('My IP');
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
    setLang('ar');
    const ar = [0, 1, 2, 3, 11, 100].map(n => t('subs.daysLeft', { n }));
    expect(new Set(ar).size).toBe(6); // six distinct Arabic forms
  });

  it('hasKey guards unknown keys', () => {
    expect(hasKey('tab.myip')).toBe(true);
    expect(hasKey('nope')).toBe(false);
  });

  it('loadLang is idempotent', async () => {
    await loadLang('fr');
    await loadLang('fr');
    setLang('fr');
    expect(t('tab.settings')).toBe('Paramètres');
  });
});

describe('language detection', () => {
  it.each([
    ['de-DE', 'de'], ['uk-UA', 'uk'], ['ru_RU', 'ru'], ['pt', 'pt-BR'], ['pt-PT', 'pt-PT'], ['pt_BR', 'pt-BR'],
    ['es', 'es'], ['es-ES', 'es'], ['es-MX', 'es-419'], ['es-419', 'es-419'], ['en-US', 'en'], ['en-GB', 'en-GB'],
    ['en-AU', 'en-GB'], ['zh', 'zh-CN'], ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-Hant-HK', 'zh-TW'], ['zh-Hans-CN', 'zh-CN'],
    ['nb-NO', 'no'], ['nn', 'no'], ['tl', 'fil'], ['fil-PH', 'fil'], ['iw', 'he'], ['he-IL', 'he'], ['in', 'id'], ['sr-Latn-RS', 'sr'],
    ['ar-EG', 'ar'], ['fa-IR', 'fa'], ['xx', null], ['', null],
  ])('%s → %s', (tag, out) => expect(matchLang(tag)).toBe(out));

  it('takes the first supported entry', () => {
    expect(detectLang(['xx', 'uk-UA', 'en'])).toBe('uk');
    expect(detectLang(['fr', 'de'])).toBe('fr');
    expect(detectLang(['xx'], 'ru')).toBe('ru');
    expect(detectLang(undefined)).toBe('en');
  });

  it('isLang', () => {
    expect(isLang('uk')).toBe(true);
    expect(isLang('pt-BR')).toBe(true);
    expect(isLang('pt')).toBe(false);
    expect(isLang(1)).toBe(false);
  });
});

describe('fmt', () => {
  it('formats dates per language and tolerates bad input', () => {
    expect(fmt.date('2026-03-05T12:00:00Z')).toBe('3/5/2026');
    setLang('ru');
    expect(fmt.date('2026-03-05T12:00:00Z')).toBe('05.03.2026');
    setLang('en-GB');
    expect(fmt.date('2026-03-05T12:00:00Z')).toBe('05/03/2026');
    expect(fmt.date(null)).toBeNull();
    expect(fmt.date('garbage')).toBeNull();
  });
  it('formats numbers', () => {
    expect(fmt.number(1234567)).toBe('1,234,567');
    expect(fmt.compact(1_500_000)).toBe('1.5M');
    setLang('ru');
    expect(fmt.number(1234567)).toMatch(/^1\s234\s567$/);
    setLang('de');
    expect(fmt.number(1234567)).toBe('1.234.567');
  });
});

// Keep MsgKey referenced so the type import is checked.
export type _K = MsgKey;
