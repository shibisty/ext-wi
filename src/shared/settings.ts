import { detectLang, isLang, type Lang } from './i18n';
import { getItem, setItem } from './storage';

export const THEMES = ['auto', 'light', 'dark'] as const;
export type ThemePref = (typeof THEMES)[number];
export type LangPref = 'auto' | Lang;

export const FONT_SIZES = ['normal', 'large', 'xlarge'] as const;
export type FontSize = (typeof FONT_SIZES)[number];

/** Accessibility preferences. Every option is opt-in and independent of the theme. */
export interface A11ySettings {
  fontSize: FontSize;
  /** Stronger text/border colours on top of the light or dark theme. */
  highContrast: boolean;
  /** No transitions or animated scrolling (also follows the OS setting when off). */
  reduceMotion: boolean;
  /** Wider letter, word and line spacing (WCAG 1.4.12). */
  textSpacing: boolean;
  /** Thick, high-visibility keyboard focus ring. */
  strongFocus: boolean;
  /** Always underline links. */
  underlineLinks: boolean;
}

export interface Settings {
  /** Badge turns red when a watched domain expires within this many days. */
  warnDays: number;
  theme: ThemePref;
  lang: LangPref;
  a11y: A11ySettings;
}

export const SETTINGS_KEY = 'settings';
export const DEFAULT_A11Y: A11ySettings = {
  fontSize: 'normal',
  highContrast: false,
  reduceMotion: false,
  textSpacing: false,
  strongFocus: false,
  underlineLinks: false,
};
export const DEFAULT_SETTINGS: Settings = { warnDays: 30, theme: 'auto', lang: 'auto', a11y: DEFAULT_A11Y };

export const A11Y_FLAGS = ['highContrast', 'reduceMotion', 'textSpacing', 'strongFocus', 'underlineLinks'] as const;
export type A11yFlag = (typeof A11Y_FLAGS)[number];

export function sanitizeA11y(raw: unknown): A11ySettings {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof A11ySettings, unknown>>;
  const out = { ...DEFAULT_A11Y };
  if ((FONT_SIZES as readonly unknown[]).includes(a.fontSize)) out.fontSize = a.fontSize as FontSize;
  for (const f of A11Y_FLAGS) if (typeof a[f] === 'boolean') out[f] = a[f] as boolean;
  return out;
}

/** Coerces anything (old versions, hand-edited storage) into valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const warn = Math.round(Number(s.warnDays));
  return {
    warnDays: Number.isFinite(warn) && warn >= 1 ? warn : DEFAULT_SETTINGS.warnDays,
    theme: (THEMES as readonly unknown[]).includes(s.theme) ? (s.theme as ThemePref) : DEFAULT_SETTINGS.theme,
    lang: s.lang === 'auto' || isLang(s.lang) ? (s.lang as LangPref) : DEFAULT_SETTINGS.lang,
    a11y: sanitizeA11y(s.a11y),
  };
}

export async function getSettings(): Promise<Settings> {
  return sanitizeSettings(await getItem(SETTINGS_KEY));
}

/** Read-modify-write calls are queued so quick successive changes never overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  return serialized(async () => {
    const next = sanitizeSettings({ ...(await getSettings()), ...patch });
    await setItem(SETTINGS_KEY, next);
    return next;
  });
}

export function saveA11y(patch: Partial<A11ySettings>): Promise<Settings> {
  return serialized(async () => {
    const cur = await getSettings();
    const next = sanitizeSettings({ ...cur, a11y: { ...cur.a11y, ...patch } });
    await setItem(SETTINGS_KEY, next);
    return next;
  });
}

/** Initial accessibility values suggested from OS preferences (used on first run). */
export function a11yFromSystem(match: (q: string) => boolean): A11ySettings {
  return {
    ...DEFAULT_A11Y,
    highContrast: match('(prefers-contrast: more)') || match('(forced-colors: active)'),
    reduceMotion: match('(prefers-reduced-motion: reduce)'),
  };
}

// ---------- first-run onboarding ----------

/**
 * pending — just installed, popup never opened (badge shows NEW);
 * welcome — accessibility/welcome screen shown at least once;
 * tour    — welcome finished, tour not finished yet;
 * done    — finished or skipped. Missing = installed before onboarding existed → treated as done.
 */
export const ONBOARDING_KEY = 'onboarding';
export const ONBOARDING_STATES = ['pending', 'welcome', 'tour', 'done'] as const;
export type OnboardingState = (typeof ONBOARDING_STATES)[number];

export async function getOnboarding(): Promise<OnboardingState> {
  const v = await getItem<string>(ONBOARDING_KEY);
  return (ONBOARDING_STATES as readonly unknown[]).includes(v) ? (v as OnboardingState) : 'done';
}

export const setOnboarding = (v: OnboardingState) => setItem(ONBOARDING_KEY, v);

/** Concrete UI language for a preference. */
export function resolveLang(pref: LangPref, browserLangs: readonly string[] | undefined): Lang {
  return pref === 'auto' ? detectLang(browserLangs) : pref;
}

export function browserLanguages(): readonly string[] {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const list = nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : [];
  try {
    const ui = chrome.i18n?.getUILanguage?.();
    if (ui) return [ui, ...list];
  } catch {
    /* not in an extension context */
  }
  return list;
}
