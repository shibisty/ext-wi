import en from './locales/en.json';
import type { Dict, Msg, Plural } from './types';

export type { Dict, Msg, Plural } from './types';

/** English is the source of truth: every key must exist there. */
export type MsgKey = keyof typeof en;
export type Params = Record<string, string | number>;

/**
 * Technical terms and product names shown the same in every language.
 * Translations may omit them; English is used.
 */
export const INVARIANT_KEYS = [
  'ip.title', 'ip.asn', 'domain.dnssec', 'domain.ns', 'domain.abuse', 'dns.title', 'whois.title',
  'pop.rankValue', 'br.dnt', 'badge.title', 'link.icann', 'myip.hostname',
] as const satisfies readonly MsgKey[];

/**
 * UI languages = the Chrome Web Store locale set. Codes are BCP 47 (used with Intl);
 * the locale file and the _locales folder use the same code with "_" (pt-BR → pt_BR).
 * en_US has no file of its own: it is English.
 */
export const LANGS = [
  'ar', 'am', 'bg', 'bn', 'ca', 'cs', 'da', 'de', 'el', 'en', 'en-GB', 'es', 'es-419', 'et', 'fa', 'fi', 'fil',
  'fr', 'gu', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'kn', 'ko', 'lt', 'lv', 'ml', 'mr', 'ms', 'nl', 'no',
  'pl', 'pt-BR', 'pt-PT', 'ro', 'ru', 'sk', 'sl', 'sr', 'sv', 'sw', 'ta', 'te', 'th', 'tr', 'uk', 'vi',
  'zh-CN', 'zh-TW',
] as const;
export type Lang = (typeof LANGS)[number];

/** Language names are shown in their own language, regardless of the UI language. */
export const LANG_NAMES: Record<Lang, string> = {
  ar: 'العربية', am: 'አማርኛ', bg: 'Български', bn: 'বাংলা', ca: 'Català', cs: 'Čeština', da: 'Dansk',
  de: 'Deutsch', el: 'Ελληνικά', en: 'English', 'en-GB': 'English (UK)', es: 'Español (España)',
  'es-419': 'Español (Latinoamérica)', et: 'Eesti', fa: 'فارسی', fi: 'Suomi', fil: 'Filipino', fr: 'Français',
  gu: 'ગુજરાતી', he: 'עברית', hi: 'हिन्दी', hr: 'Hrvatski', hu: 'Magyar', id: 'Bahasa Indonesia', it: 'Italiano',
  ja: '日本語', kn: 'ಕನ್ನಡ', ko: '한국어', lt: 'Lietuvių', lv: 'Latviešu', ml: 'മലയാളം', mr: 'मराठी',
  ms: 'Bahasa Melayu', nl: 'Nederlands', no: 'Norsk', pl: 'Polski', 'pt-BR': 'Português (Brasil)',
  'pt-PT': 'Português (Portugal)', ro: 'Română', ru: 'Русский', sk: 'Slovenčina', sl: 'Slovenščina',
  sr: 'Српски', sv: 'Svenska', sw: 'Kiswahili', ta: 'தமிழ்', te: 'తెలుగు', th: 'ไทย', tr: 'Türkçe',
  uk: 'Українська', vi: 'Tiếng Việt', 'zh-CN': '简体中文', 'zh-TW': '繁體中文',
};

export const RTL_LANGS: readonly Lang[] = ['ar', 'fa', 'he'];
export const langDir = (lang: Lang): 'rtl' | 'ltr' => (RTL_LANGS.includes(lang) ? 'rtl' : 'ltr');

/** File / _locales folder name for a language: pt-BR → pt_BR. */
export const localeFolder = (lang: Lang) => lang.replace('-', '_');

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

// ---------- loading ----------

/** A locale file may extend another one and contain only the differences (en_GB → en). */
type LocaleFile = Dict & { '@extends'?: string };

const files = import.meta.glob<LocaleFile>('./locales/*.json', { import: 'default' });
const loaded = new Map<Lang, Dict>([['en', en as Dict]]);

async function readFile(lang: Lang): Promise<LocaleFile> {
  const load = files[`./locales/${localeFolder(lang)}.json`];
  if (!load) throw new Error(`No locale file for ${lang}`);
  return load();
}

/** Loads a language (and the language it extends). Safe to call repeatedly. */
export async function loadLang(lang: Lang): Promise<void> {
  if (loaded.has(lang)) return;
  const { '@extends': base, ...own } = await readFile(lang);
  let dict = own as Dict;
  if (base && isLang(base)) {
    await loadLang(base);
    dict = { ...loaded.get(base)!, ...own } as Dict;
  }
  loaded.set(lang, dict);
}

export const preloadAll = () => Promise.all(LANGS.map(loadLang));

/** The merged dictionary for a language, if loaded (for tests and tooling). */
export const dictionary = (lang: Lang): Dict | undefined => loaded.get(lang);

// ---------- detection ----------

const ALIASES: Record<string, Lang> = {
  'en-us': 'en', 'en-au': 'en-GB', 'en-nz': 'en-GB', 'en-ie': 'en-GB', 'en-in': 'en-GB', 'en-za': 'en-GB',
  'es-es': 'es',
  'pt': 'pt-BR',
  'zh': 'zh-CN', 'zh-sg': 'zh-CN', 'zh-hans': 'zh-CN', 'zh-tw': 'zh-TW', 'zh-hk': 'zh-TW', 'zh-mo': 'zh-TW', 'zh-hant': 'zh-TW',
  'nb': 'no', 'nn': 'no', 'tl': 'fil', 'iw': 'he', 'in': 'id', 'sr-cyrl': 'sr', 'sr-latn': 'sr',
};

/** Maps one BCP 47 / Chrome tag (pt_BR, zh-Hant-HK, es-MX …) to a supported language. */
export function matchLang(tag: string): Lang | null {
  const norm = tag.trim().replace(/_/g, '-').toLowerCase();
  if (!norm) return null;
  const exact = LANGS.find(l => l.toLowerCase() === norm);
  if (exact) return exact;
  const parts = norm.split('-');
  for (let i = parts.length; i > 0; i--) {
    const prefix = parts.slice(0, i).join('-');
    if (ALIASES[prefix]) return ALIASES[prefix];
  }
  const base = parts[0]!;
  // Any Spanish region other than Spain → Latin American Spanish.
  if (base === 'es' && parts[1] && parts[1] !== 'es') return 'es-419';
  if (base === 'pt' && parts[1] === 'pt') return 'pt-PT';
  if (base === 'en' && parts[1] === 'gb') return 'en-GB';
  return isLang(base) ? base : ALIASES[base] ?? null;
}

/** Picks the first supported language from a preference list (e.g. navigator.languages). */
export function detectLang(prefs: readonly string[] | undefined, fallback: Lang = 'en'): Lang {
  for (const tag of prefs ?? []) {
    const m = matchLang(tag);
    if (m) return m;
  }
  return fallback;
}

// ---------- translation ----------

let current: Lang = 'en';

/** Switches the UI language. Call loadLang() first; until then English is used. */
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

const pluralRules = new Map<string, Intl.PluralRules>();
function pickPlural(p: Plural, n: number, lang: Lang): string {
  let rules = pluralRules.get(lang);
  if (!rules) pluralRules.set(lang, (rules = new Intl.PluralRules(lang)));
  const cat = rules.select(n) as keyof Plural;
  return p[cat] ?? p.other;
}

/**
 * Translates a key. For plural messages pass the count as `params.n`.
 * Missing translations fall back to English, then to the key itself.
 */
export function t(key: MsgKey, params?: Params): string {
  const msg: Msg | undefined = loaded.get(current)?.[key] ?? (en as Dict)[key];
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
