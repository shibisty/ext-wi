import { errorText } from '@/shared/errors';
import { hasKey, t } from '@/shared/i18n';

export function $<T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T {
  const e = root.querySelector<T>(sel);
  if (!e) throw new Error(`Element not found: ${sel}`);
  return e;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string | null,
  text?: string | null,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** [label, value, css class]. Rows with empty values are skipped. */
export type Row = [label: string, value: string | readonly string[] | null | undefined | false, cls?: string];

const isEmpty = (v: Row[1]) => v == null || v === false || v === '' || (Array.isArray(v) && !v.length);

/** Card with a title and copy-on-click key/value rows. */
export function section(title: string, rows: Row[]): HTMLElement {
  const s = el('section');
  s.append(el('h2', null, title));
  for (const [k, v, cls] of rows) {
    if (isEmpty(v)) continue;
    const r = el('div', 'row');
    r.append(el('div', 'k', k));
    const val = el('div', ['v', 'copy', cls].filter(Boolean).join(' '), Array.isArray(v) ? v.join('\n') : String(v));
    val.dir = 'auto'; // domains, IPs and registrar names keep their own direction inside RTL UIs
    makeCopyable(val, () => val.textContent ?? '');
    r.append(val);
    s.append(r);
  }
  return s;
}

/** Click, Enter or Space copies the value; reachable with Tab. */
export function makeCopyable(node: HTMLElement, text: () => string): void {
  node.title = t('common.copyHint');
  node.tabIndex = 0;
  node.setAttribute('role', 'button');
  node.addEventListener('click', () => void copy(text()));
  node.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void copy(text());
    }
  });
}

/** Non-copyable key/value row that can hold controls. */
export function kv(label: string, value: string | Node, cls?: string): HTMLElement {
  const r = el('div', 'row');
  r.append(el('div', 'k', label));
  const v = el('div', ['v', cls].filter(Boolean).join(' '));
  if (typeof value === 'string') v.dir = 'auto';
  v.append(value);
  r.append(v);
  return r;
}

export function errBlock(title: string, e: unknown): HTMLElement {
  const s = el('section');
  s.append(el('h2', null, title), el('div', 'err', errorText(e)));
  return s;
}

export const message = (text: string) => el('div', 'msg', text);

export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  const toast = el('div', 'toast', t('common.copied'));
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  setTimeout(() => toast.remove(), 900);
}

/**
 * Fills static markup: data-i18n → textContent, data-i18n-<attr> → attribute
 * (title, placeholder, aria-label).
 */
export function applyI18n(root: ParentNode = document): void {
  for (const node of root.querySelectorAll<HTMLElement>('*')) {
    for (const { name, value } of [...node.attributes]) {
      if (!name.startsWith('data-i18n') || !hasKey(value)) continue;
      const attr = name.slice('data-i18n'.length + 1);
      if (attr) node.setAttribute(attr, t(value));
      else node.textContent = t(value);
    }
  }
}

/** True when the UI is right-to-left (ar, fa, he): horizontal arrow keys are mirrored. */
export const isRtl = () => document.documentElement.dir === 'rtl';

/** ArrowRight/ArrowLeft as logical "next"/"previous" in the current writing direction. */
export function arrowStep(key: string): 1 | -1 | 0 {
  const fwd = isRtl() ? 'ArrowLeft' : 'ArrowRight';
  const back = isRtl() ? 'ArrowRight' : 'ArrowLeft';
  return key === fwd ? 1 : key === back ? -1 : 0;
}
