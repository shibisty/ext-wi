import { arrowStep } from './ui/dom';

export const TABS = ['myip', 'search', 'subs', 'settings'] as const;
export type Tab = (typeof TABS)[number];

type Handler = () => void;
const handlers = new Map<Tab, Handler>();
let currentTab: Tab | null = null;

export const isTab = (v: unknown): v is Tab => typeof v === 'string' && (TABS as readonly string[]).includes(v);

const tabButtons = () => [...document.querySelectorAll<HTMLButtonElement>('#tabs [data-tab]')];

/** A view registers what to do when its tab becomes visible. */
export function onShow(tab: Tab, fn: Handler): void {
  handlers.set(tab, fn);
}

export function showTab(name: Tab, { focus = false } = {}): void {
  currentTab = name;
  for (const b of tabButtons()) {
    const on = b.dataset.tab === name;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1; // roving tabindex: one tab stop for the whole tab list
    if (on && focus) b.focus();
  }
  for (const tab of TABS) {
    const view = document.getElementById('v-' + tab);
    if (view) view.hidden = tab !== name;
  }
  handlers.get(name)?.();
}

export const activeTab = () => currentTab;

/** WAI-ARIA tabs: click, or ←/→/Home/End while a tab has focus (automatic activation). */
export function initTabs(): void {
  for (const b of tabButtons()) {
    b.addEventListener('click', () => {
      if (isTab(b.dataset.tab)) showTab(b.dataset.tab);
    });
  }
  document.getElementById('tabs')?.addEventListener('keydown', e => {
    const buttons = tabButtons();
    const i = buttons.findIndex(b => b === document.activeElement);
    if (i < 0) return;
    const last = buttons.length - 1;
    const step = arrowStep(e.key);
    const j =
      step === 1 ? (i === last ? 0 : i + 1)
      : step === -1 ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    const tab = buttons[j]?.dataset.tab;
    if (j < 0 || !isTab(tab)) return;
    e.preventDefault();
    showTab(tab, { focus: true });
  });
}

/** For tests. */
export function resetRouter(): void {
  handlers.clear();
  currentTab = null;
}
