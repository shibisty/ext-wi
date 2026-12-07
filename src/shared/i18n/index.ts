import { en } from './locales/en';
import { ru } from './locales/ru';
import { uk } from './locales/uk';
import type { Msg, Plural } from './types';

export type { Msg, Plural } from './types';

/** English is the source of truth: every key must exist there. */
export type MsgKey = keyof typeof en;
/** A complete translation — the compiler rejects a locale with missing or extra keys. */
export type Locale = Record<MsgKey, Msg>;
export type Params = Record<string, string | number>;

export const LANGS = ['en', 'ru', 'uk'] as const;
export type Lang = (typeof LANGS)[number];

/** Language names are shown in their own language, regardless of the UI language. */
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  ru: 'Русский',
  uk: 'Українська',
};

const DICTS: Record<Lang, Locale> = { en, ru, uk };

let current: Lang = 'en';

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** Picks the first supported language from a BCP-47 list (e.g. navigator.languages). */
export function detectLang(prefs: readonly string[] | undefined, fallback: Lang = 'en'): Lang {
  for (const tag of prefs ?? []) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return fallback;
}

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

function interpolate(s: string, params?: Params): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

function pickPlural(p: Plural, n: number, lang: Lang): string {
  const cat = new Intl.PluralRules(lang).select(n) as keyof Plural;
  return p[cat] ?? p.other;
}

/**
 * Translates a key. For plural messages pass the count as `params.n`.
 * Missing translations fall back to English, then to the key itself.
 */
export function t(key: MsgKey, params?: Params): string {
  const msg: Msg | undefined = DICTS[current][key] ?? en[key];
  if (msg == null) return key;
  if (typeof msg === 'string') return interpolate(msg, params);
  const n = Number(params?.n ?? 0);
  return interpolate(pickPlural(msg, n, current), params);
}

export function hasKey(key: string): key is MsgKey {
  return key in en;
}

// ---------- locale-aware formatting ----------

export const fmt = {
  date(d: string | number | Date | null | undefined): string | null {
    if (d == null || d === '') return null;
    const x = new Date(d);
    return Number.isNaN(x.getTime()) ? null : x.toLocaleDateString(current);
  },
  dateTime(d: string | number | Date): string {
    return new Date(d).toLocaleString(current, { dateStyle: 'short', timeStyle: 'short' });
  },
  number(n: number): string {
    return n.toLocaleString(current);
  },
  /** Compact form: 1.5M, 1,5 млн, 300 тис. */
  compact(n: number): string {
    return new Intl.NumberFormat(current, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  },
};
