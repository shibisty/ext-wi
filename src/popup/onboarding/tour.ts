// Guided tour of the popup: a spotlight over one element at a time plus a card with text and controls.

import { t, type MsgKey } from '@/shared/i18n';
import { prefersReducedMotion } from '../a11y';
import { showTab, type Tab } from '../router';
import { el } from '../ui/dom';
import { setBackgroundInert, trapFocus } from './modal';

export interface TourStep {
  tab: Tab;
  /** CSS selector of the element to highlight. */
  target: string;
  title: MsgKey;
  text: MsgKey;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { tab: 'myip', target: '#tabs', title: 'tour.tabsTitle', text: 'tour.tabsText' },
  { tab: 'myip', target: '#myip', title: 'tour.myipTitle', text: 'tour.myipText' },
  { tab: 'myip', target: '#myipRefresh', title: 'tour.refreshTitle', text: 'tour.refreshText' },
  { tab: 'search', target: '#searchForm', title: 'tour.searchTitle', text: 'tour.searchText' },
  { tab: 'subs', target: '#addForm', title: 'tour.subsTitle', text: 'tour.subsText' },
  { tab: 'subs', target: '#alertBox', title: 'tour.alertTitle', text: 'tour.alertText' },
  { tab: 'settings', target: '#tab-settings', title: 'tour.settingsTitle', text: 'tour.settingsText' },
];

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 4;
const GAP = 10;
const MARGIN = 8;

/**
 * Where the card goes: below the target if it fits, otherwise above, otherwise pinned to the bottom.
 * Pure so it can be unit-tested without layout.
 */
export function placeCard(target: Rect, card: { width: number; height: number }, viewport: { width: number; height: number }) {
  const below = target.top + target.height + GAP;
  const above = target.top - GAP - card.height;
  const top =
    below + card.height <= viewport.height - MARGIN ? below
    : above >= MARGIN ? above
    : Math.max(MARGIN, viewport.height - card.height - MARGIN);
  const left = Math.min(Math.max(MARGIN, target.left), Math.max(MARGIN, viewport.width - card.width - MARGIN));
  return { top: Math.round(top), left: Math.round(left), placement: top === below ? 'below' : top === above ? 'above' : 'overlay' };
}

function targetRect(step: TourStep): Rect | null {
  let node = document.querySelector<HTMLElement>(step.target);
  if (node && node.getBoundingClientRect().height < 8) node = node.closest<HTMLElement>('[role=tabpanel]') ?? node;
  if (!node) return null;
  node.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  const r = node.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export interface TourOptions {
  steps?: readonly TourStep[];
  /** completed = reached the end; false = skipped. */
  onEnd?: (completed: boolean) => void;
}

export interface TourHandle {
  go(i: number): void;
  end(completed: boolean): void;
  readonly index: number;
  readonly root: HTMLElement;
}

export function startTour({ steps = TOUR_STEPS, onEnd }: TourOptions = {}): TourHandle {
  document.getElementById('tour')?.remove();

  const root = el('div', 'tour');
  root.id = 'tour';
  const spot = el('div', 'tour-spot');
  spot.setAttribute('aria-hidden', 'true');

  const card = el('div', 'tour-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', t('tour.label'));
  const counter = el('div', 'tour-count');
  const title = el('h2', 'tour-title');
  title.id = 'tour-title';
  const text = el('p', 'tour-text');
  text.id = 'tour-text';
  card.setAttribute('aria-describedby', 'tour-text');
  const live = el('div', 'sr-only');
  live.setAttribute('aria-live', 'polite');

  const skip = el('button', 'linkish', t('tour.skip'));
  skip.type = 'button';
  const back = el('button', 'secondary', t('tour.back'));
  back.type = 'button';
  const next = el('button', null, t('tour.next'));
  next.type = 'button';
  const actions = el('div', 'actions');
  actions.append(skip, el('span', 'grow'), back, next);

  card.append(counter, title, text, actions, live);
  root.append(spot, card);
  document.body.append(root);
  setBackgroundInert(true);
  const releaseTrap = trapFocus(card);

  let index = 0;
  let ended = false;

  const position = () => {
    const step = steps[index];
    if (!step) return;
    const r = targetRect(step);
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (r) {
      Object.assign(spot.style, {
        top: `${r.top - PAD}px`, left: `${r.left - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px`,
      });
      spot.hidden = false;
    } else {
      spot.hidden = true;
    }
    const cardSize = { width: card.offsetWidth || 300, height: card.offsetHeight || 160 };
    const p = placeCard(r ?? { top: vh / 2, left: MARGIN, width: 0, height: 0 }, cardSize, { width: vw, height: vh });
    Object.assign(card.style, { top: `${p.top}px`, left: `${p.left}px` });
    card.dataset.placement = p.placement;
  };

  const go = (i: number) => {
    index = Math.max(0, Math.min(i, steps.length - 1));
    const step = steps[index]!;
    showTab(step.tab);
    counter.textContent = t('tour.step', { n: index + 1, total: steps.length });
    title.textContent = t(step.title);
    text.textContent = t(step.text);
    live.textContent = `${counter.textContent}. ${title.textContent}. ${text.textContent}`;
    back.disabled = index === 0;
    const isLast = index === steps.length - 1;
    next.textContent = t(isLast ? 'tour.done' : 'tour.next');
    root.dataset.step = String(index);
    requestAnimationFrame(position);
    next.focus();
  };

  const end = (completed: boolean) => {
    if (ended) return;
    ended = true;
    releaseTrap();
    window.removeEventListener('resize', position);
    observer?.disconnect();
    root.remove();
    setBackgroundInert(false);
    document.querySelector<HTMLElement>('#tabs [aria-selected=true]')?.focus();
    onEnd?.(completed);
  };

  next.addEventListener('click', () => (index === steps.length - 1 ? end(true) : go(index + 1)));
  back.addEventListener('click', () => go(index - 1));
  skip.addEventListener('click', () => end(false));
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') end(false);
    else if (e.key === 'ArrowRight' && !(e.target instanceof HTMLInputElement)) next.click();
    else if (e.key === 'ArrowLeft' && index > 0) go(index - 1);
    else return;
    e.preventDefault();
  });
  // Clicking the dimmed area does nothing — only the card's buttons move the tour.
  root.addEventListener('click', e => {
    if (e.target === root) e.stopPropagation();
  });

  // Content loads asynchronously (IP info, lists) and shifts layout: keep the spotlight in place.
  window.addEventListener('resize', position);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => position()) : null;
  observer?.observe(document.body);

  go(0);
  return {
    go,
    end,
    get index() {
      return index;
    },
    root,
  };
}
