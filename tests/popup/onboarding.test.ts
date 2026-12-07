import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
const until = (fn: () => unknown) => vi.waitFor(() => expect(fn()).toBeTruthy(), { timeout: 2000 });
const key = (target: EventTarget, k: string, extra: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }));

async function load() {
  vi.resetModules();
  document.body.innerHTML = body;
  document.documentElement.className = '';
  for (const a of ['data-font', 'data-contrast', 'data-motion', 'data-spacing', 'data-focus', 'data-links']) {
    document.documentElement.removeAttribute(a);
  }
  const i18n = await import('@/shared/i18n');
  i18n.setLang('en');
  const router = await import('@/popup/router');
  router.initTabs();
  router.showTab('myip');
  return {
    router,
    onboarding: await import('@/popup/onboarding'),
    tour: await import('@/popup/onboarding/tour'),
    a11y: await import('@/popup/a11y'),
  };
}

const state = () => chromeMock.store.get('onboarding');
const inert = () => document.querySelector('main')!.hasAttribute('inert');

describe('applyA11y', () => {
  it('maps settings to data attributes and back', async () => {
    const { a11y } = await load();
    const root = document.documentElement;
    a11y.applyA11y({ fontSize: 'large', highContrast: true, reduceMotion: true, textSpacing: true, strongFocus: true, underlineLinks: true });
    expect(['data-font', 'data-contrast', 'data-motion', 'data-spacing', 'data-focus', 'data-links'].map(a => root.getAttribute(a))).toEqual([
      'large', 'high', 'reduce', 'wide', 'strong', 'underline',
    ]);
    expect(a11y.prefersReducedMotion()).toBe(true);
    a11y.applyA11y({ fontSize: 'normal', highContrast: false, reduceMotion: false, textSpacing: false, strongFocus: false, underlineLinks: false });
    expect([...root.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-theme')).toEqual([]);
  });

  it('restores from the localStorage mirror before settings load', async () => {
    const { a11y } = await load();
    a11y.applyA11y({ fontSize: 'xlarge', highContrast: false, reduceMotion: false, textSpacing: false, strongFocus: true, underlineLinks: false });
    document.documentElement.removeAttribute('data-font');
    expect(a11y.applyMirroredA11y().fontSize).toBe('xlarge');
    expect(document.documentElement.getAttribute('data-font')).toBe('xlarge');
    localStorage.setItem('a11y', '{broken');
    expect(a11y.applyMirroredA11y().fontSize).toBe('normal');
  });
});

describe('first run', () => {
  it('existing installs (no flag) see nothing', async () => {
    const { onboarding } = await load();
    expect(await onboarding.runOnboarding({ onLangChange: () => {} })).toBe(false);
    expect(document.getElementById('welcome')).toBeNull();
  });

  it('fresh install: accessibility screen first, OS preferences pre-selected', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }));
    await chrome.storage.local.set({ onboarding: 'pending' });
    const { onboarding } = await load();
    expect(await onboarding.runOnboarding({ onLangChange: () => {} })).toBe(true);

    const dlg = document.getElementById('welcome')!;
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.id).toBe('welcome-title');
    expect(inert()).toBe(true);
    // Accessibility section comes before language/theme
    expect([...dlg.querySelectorAll('h2')].map(h => h.textContent)).toEqual(['Accessibility', 'Language and theme']);
    expect(state()).toBe('welcome');
    expect(document.documentElement.getAttribute('data-motion')).toBe('reduce');
    const motion = [...dlg.querySelectorAll<HTMLInputElement>('input[role=switch]')][1]!;
    expect(motion.checked).toBe(true);
  });

  it('pre-selection happens only once — a reopened welcome keeps the user choice', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await chrome.storage.local.set({ onboarding: 'welcome' });
    const { onboarding } = await load();
    await onboarding.runOnboarding({ onLangChange: () => {} });
    expect(document.documentElement.hasAttribute('data-contrast')).toBe(false);
  });

  it('a switch on the welcome screen applies immediately', async () => {
    await chrome.storage.local.set({ onboarding: 'pending' });
    const { onboarding } = await load();
    await onboarding.runOnboarding({ onLangChange: () => {} });
    const sw = [...document.querySelectorAll<HTMLInputElement>('#welcome input[role=switch]')];
    sw[3]!.click(); // strong focus
    expect(document.documentElement.getAttribute('data-focus')).toBe('strong');
    await until(() => (chromeMock.store.get('settings') as { a11y: { strongFocus: boolean } }).a11y.strongFocus);
  });

  it('Skip (or Escape) finishes onboarding without the tour', async () => {
    await chrome.storage.local.set({ onboarding: 'pending' });
    const { onboarding } = await load();
    await onboarding.runOnboarding({ onLangChange: () => {} });
    key(document.getElementById('welcome')!, 'Escape');
    expect(document.getElementById('welcome')).toBeNull();
    expect(inert()).toBe(false);
    await until(() => state() === 'done');
    expect(document.getElementById('tour')).toBeNull();
  });

  it('Continue starts the tour; closing mid-tour resumes the tour next time', async () => {
    await chrome.storage.local.set({ onboarding: 'pending' });
    let env = await load();
    await env.onboarding.runOnboarding({ onLangChange: () => {} });
    (document.querySelector('#welcome [data-action=continue]') as HTMLButtonElement).click();
    expect(document.getElementById('tour')).not.toBeNull();
    await until(() => state() === 'tour');

    env = await load(); // popup reopened
    await env.onboarding.runOnboarding({ onLangChange: () => {} });
    expect(document.getElementById('welcome')).toBeNull();
    expect(document.getElementById('tour')).not.toBeNull();
  });

  it('Tab is trapped inside the welcome dialog', async () => {
    await chrome.storage.local.set({ onboarding: 'welcome' });
    const { onboarding } = await load();
    await onboarding.runOnboarding({ onLangChange: () => {} });
    const go = document.querySelector('#welcome [data-action=continue]') as HTMLButtonElement;
    go.focus();
    key(go, 'Tab');
    expect(document.getElementById('welcome')!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(go);
  });
});

describe('tour', () => {
  it('walks through every step, switching tabs and updating text', async () => {
    const { tour } = await load();
    const onEnd = vi.fn();
    const h = tour.startTour({ onEnd });
    const card = document.querySelector('.tour-card')!;
    const next = () => [...card.querySelectorAll('button')].at(-1)!;
    const back = () => [...card.querySelectorAll('button')].at(-2)! as HTMLButtonElement;

    expect(card.querySelector('.tour-count')!.textContent).toBe(`Step 1 of ${tour.TOUR_STEPS.length}`);
    expect(card.querySelector('.tour-title')!.textContent).toBe('Four tabs');
    expect(back().disabled).toBe(true);
    expect(document.activeElement).toBe(next());
    expect(inert()).toBe(true);

    const seenTabs: (string | null)[] = [];
    for (let i = 1; i < tour.TOUR_STEPS.length; i++) {
      next().click();
      seenTabs.push(document.querySelector('[role=tab][aria-selected=true]')!.getAttribute('data-tab'));
    }
    expect(seenTabs).toEqual(tour.TOUR_STEPS.slice(1).map(s => s.tab));
    expect(next().textContent).toBe('Done');
    expect(card.querySelector('.sr-only')!.textContent).toContain('Settings');

    back().click();
    expect(h.index).toBe(tour.TOUR_STEPS.length - 2);
    h.go(99);
    next().click();
    expect(onEnd).toHaveBeenCalledWith(true);
    expect(document.getElementById('tour')).toBeNull();
    expect(inert()).toBe(false);
  });

  it('keyboard: → next, ← back, Escape skips', async () => {
    const { tour } = await load();
    const onEnd = vi.fn();
    const h = tour.startTour({ onEnd });
    key(h.root, 'ArrowRight');
    key(h.root, 'ArrowRight');
    expect(h.index).toBe(2);
    key(h.root, 'ArrowLeft');
    expect(h.index).toBe(1);
    key(h.root, 'Escape');
    expect(onEnd).toHaveBeenCalledWith(false);
    h.end(true); // second end is ignored
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('every step target exists in the popup markup', async () => {
    const { tour } = await load();
    for (const s of tour.TOUR_STEPS) expect(document.querySelector(s.target), s.target).not.toBeNull();
  });

  it('runTour marks onboarding done at the end, even when skipped', async () => {
    await chrome.storage.local.set({ onboarding: 'tour' });
    const { onboarding } = await load();
    const h = onboarding.runTour();
    h.end(false);
    await until(() => state() === 'done');
  });
});

describe('placeCard', () => {
  it('below, above, or pinned when neither fits; clamped horizontally', async () => {
    const { tour } = await load();
    const vp = { width: 420, height: 580 };
    const card = { width: 300, height: 150 };
    expect(tour.placeCard({ top: 40, left: 10, width: 100, height: 30 }, card, vp)).toEqual({ top: 80, left: 10, placement: 'below' });
    expect(tour.placeCard({ top: 450, left: 10, width: 100, height: 30 }, card, vp)).toEqual({ top: 290, left: 10, placement: 'above' });
    expect(tour.placeCard({ top: 100, left: 10, width: 400, height: 400 }, { width: 300, height: 200 }, vp).placement).toBe('overlay');
    expect(tour.placeCard({ top: 40, left: 380, width: 30, height: 30 }, card, vp).left).toBe(112);
  });
});
