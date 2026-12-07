import type { ThemePref } from '@/shared/settings';

/** Mirror in localStorage so the popup can paint in the right theme before chrome.storage answers. */
const MIRROR_KEY = 'theme';

export function applyTheme(pref: ThemePref, root: HTMLElement = document.documentElement): void {
  if (pref === 'auto') delete root.dataset.theme;
  else root.dataset.theme = pref;
  try {
    localStorage.setItem(MIRROR_KEY, pref);
  } catch {
    /* storage unavailable */
  }
}

/** Synchronous early apply from the mirror; returns the mirrored preference, if any. */
export function applyMirroredTheme(root: HTMLElement = document.documentElement): ThemePref | null {
  let v: string | null = null;
  try {
    v = localStorage.getItem(MIRROR_KEY);
  } catch {
    return null;
  }
  if (v === 'light' || v === 'dark' || v === 'auto') {
    applyTheme(v, root);
    return v;
  }
  return null;
}

/** The theme actually in effect (resolves "auto" through the OS preference). */
export function effectiveTheme(pref: ThemePref): 'light' | 'dark' {
  if (pref !== 'auto') return pref;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
