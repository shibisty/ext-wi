import { describe, expect, it, vi } from 'vitest';
import { setLang } from '@/shared/i18n';
import { initTabs, onShow, resetRouter, showTab } from '@/popup/router';
import { applyMirroredTheme, applyTheme, effectiveTheme } from '@/popup/theme';
import { applyI18n, copy, errBlock, section } from '@/popup/ui/dom';
import { AppError } from '@/shared/errors';

describe('theme', () => {
  const root = () => document.documentElement;

  it('explicit themes set data-theme, auto removes it', () => {
    applyTheme('dark');
    expect(root().dataset.theme).toBe('dark');
    applyTheme('light');
    expect(root().dataset.theme).toBe('light');
    applyTheme('auto');
    expect(root().hasAttribute('data-theme')).toBe(false);
  });

  it('mirrors to localStorage for a flash-free next open', () => {
    applyTheme('dark');
    root().removeAttribute('data-theme');
    expect(applyMirroredTheme()).toBe('dark');
    expect(root().dataset.theme).toBe('dark');
    localStorage.setItem('theme', 'bogus');
    expect(applyMirroredTheme()).toBeNull();
  });

  it('effectiveTheme resolves auto through prefers-color-scheme', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('dark') }));
    expect(effectiveTheme('auto')).toBe('dark');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(effectiveTheme('auto')).toBe('light');
    expect(effectiveTheme('dark')).toBe('dark');
  });
});

describe('applyI18n', () => {
  it('fills text and attributes, ignores unknown keys', () => {
    document.body.innerHTML = `
      <button data-i18n="tab.search"></button>
      <input data-i18n-placeholder="search.placeholder">
      <b data-i18n-title="common.refresh" data-i18n-aria-label="common.refresh">↻</b>
      <i data-i18n="no.such.key">keep</i>`;
    setLang('uk');
    applyI18n();
    expect(document.querySelector('button')!.textContent).toBe('Пошук');
    expect(document.querySelector('input')!.placeholder).toBe('домен або IP');
    expect(document.querySelector('b')!.title).toBe('Оновити');
    expect(document.querySelector('b')!.getAttribute('aria-label')).toBe('Оновити');
    expect(document.querySelector('i')!.textContent).toBe('keep');
  });
});

describe('section', () => {
  it('skips empty rows, joins arrays, applies classes', () => {
    const s = section('Title', [['a', 'x'], ['b', null], ['c', []], ['d', ''], ['e', ['1', '2'], 'warn'], ['f', false]]);
    const rows = [...s.querySelectorAll('.row')].map(r => [r.querySelector('.k')!.textContent, r.querySelector('.v')!.textContent]);
    expect(rows).toEqual([['a', 'x'], ['e', '1\n2']]);
    expect(s.querySelector('.v.warn')).not.toBeNull();
    expect(s.querySelector<HTMLElement>('.v')!.dir).toBe('auto');
  });

  it('copies a value on click and shows a toast', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    document.body.replaceChildren(section('T', [['k', 'value']]));
    (document.querySelector('.v') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.toast')).not.toBeNull());
    expect(writeText).toHaveBeenCalledWith('value');
  });

  it('values are keyboard-copyable (Tab stop, Enter/Space)', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    document.body.replaceChildren(section('T', [['k', 'value']]));
    const v = document.querySelector('.v') as HTMLElement;
    expect(v.tabIndex).toBe(0);
    expect(v.getAttribute('role')).toBe('button');
    v.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    v.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    v.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  });

  it('copy() stays quiet when the clipboard is denied', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
    document.body.innerHTML = '';
    await copy('x');
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('errBlock renders translated errors', () => {
    setLang('ru');
    expect(errBlock('T', new AppError('err.badDomain')).querySelector('.err')!.textContent).toBe('Некорректный домен');
  });
});

describe('router', () => {
  it('toggles panels, aria-selected and runs the show hook', () => {
    resetRouter();
    document.body.innerHTML = `
      <nav id="tabs"><button data-tab="myip"></button><button data-tab="search"></button></nav>
      <div id="v-myip"></div><div id="v-search" hidden></div>`;
    const hook = vi.fn();
    onShow('search', hook);
    initTabs();
    showTab('myip');
    expect(document.getElementById('v-search')!.hidden).toBe(true);
    (document.querySelector('[data-tab=search]') as HTMLButtonElement).click();
    expect(hook).toHaveBeenCalledOnce();
    expect(document.getElementById('v-myip')!.hidden).toBe(true);
    expect(document.getElementById('v-search')!.hidden).toBe(false);
    expect(document.querySelector('[data-tab=search]')!.getAttribute('aria-selected')).toBe('true');
  });
});
