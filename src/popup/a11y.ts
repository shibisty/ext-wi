import { DEFAULT_A11Y, sanitizeA11y, type A11ySettings } from '@/shared/settings';

const MIRROR_KEY = 'a11y';

/**
 * Accessibility preferences become data-* attributes on <html>; popup.css does the rest.
 * Only non-default values are written, so the markup stays clean for most users.
 */
export function applyA11y(a: A11ySettings, root: HTMLElement = document.documentElement): void {
  const set = (name: string, on: boolean, value = 'on') => {
    if (on) root.setAttribute(name, value);
    else root.removeAttribute(name);
  };
  set('data-font', a.fontSize !== 'normal', a.fontSize);
  set('data-contrast', a.highContrast, 'high');
  set('data-motion', a.reduceMotion, 'reduce');
  set('data-spacing', a.textSpacing, 'wide');
  set('data-focus', a.strongFocus, 'strong');
  set('data-links', a.underlineLinks, 'underline');
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(a));
  } catch {
    /* storage unavailable */
  }
}

/** Synchronous early apply from the localStorage mirror (avoids a flash of the wrong text size). */
export function applyMirroredA11y(root: HTMLElement = document.documentElement): A11ySettings {
  let a = DEFAULT_A11Y;
  try {
    const raw = localStorage.getItem(MIRROR_KEY);
    if (raw) a = sanitizeA11y(JSON.parse(raw));
  } catch {
    /* corrupt or unavailable */
  }
  applyA11y(a, root);
  return a;
}

/** True when animations should be skipped: user setting or OS preference. */
export function prefersReducedMotion(root: HTMLElement = document.documentElement): boolean {
  if (root.getAttribute('data-motion') === 'reduce') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
