// Loads the real popup markup into jsdom and drives the views end to end
// against the chrome mock and a fake network.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockFetch, Reply } from '../helpers/fetch';
import { rdapFixture } from '../helpers/fixtures';

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));

const tick = () => new Promise(r => setTimeout(r, 0));
const until = (fn: () => unknown) => vi.waitFor(() => expect(fn()).toBeTruthy(), { timeout: 2000 });

/** Fresh module instances per test: views keep state (pending query, busy flags). */
async function loadPopup() {
  vi.resetModules();
  document.body.innerHTML = body;
  const i18n = await import('@/shared/i18n');
  const router = await import('@/popup/router');
  const dom = await import('@/popup/ui/dom');
  const views = {
    myip: await import('@/popup/views/myip'),
    search: await import('@/popup/views/search'),
    subs: await import('@/popup/views/subs'),
    settings: await import('@/popup/views/settings'),
  };
  i18n.setLang('en');
  dom.applyI18n();
  router.initTabs();
  return { i18n, router, views };
}

const network = () =>
  mockFetch([
    ['tranco', { ranks: [{ date: '2026-01-01', rank: 42 }] }],
    [/rdap\.org\/domain\/(www\.)?github\.com$/, (u: string) => (u.includes('www.') ? new Reply(404) : rdapFixture())],
    ['type=A', (u: string) => (u.endsWith('type=AAAA') ? {} : { Answer: [{ type: 1, data: '140.82.121.4' }] })],
    ['dns.google', {}],
    ['ipwho.is/140.82.121.4', { success: true, ip: '140.82.121.4', country: 'Germany', connection: { asn: 36459, org: 'GitHub' } }],
    ['ipwho.is/8.8.8.8', { success: true, ip: '8.8.8.8', connection: { isp: 'Google LLC' } }],
    [/ipwho\.is\/$/, { success: true, ip: '203.0.113.7', timezone: { id: 'Europe/Kyiv' } }],
    ['api.ipify.org', { ip: '203.0.113.7' }],
    ['api6.ipify.org', new Reply(500)],
  ]);

beforeEach(() => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: async () => {} } });
});

describe('static markup', () => {
  it('every data-i18n key in popup.html exists', async () => {
    const { i18n } = await loadPopup();
    const keys = [...body.matchAll(/data-i18n(?:-[\w-]+)?="([^"]+)"/g)].map(m => m[1]!);
    expect(keys.length).toBeGreaterThan(20);
    for (const k of keys) expect(i18n.hasKey(k), k).toBe(true);
    expect(document.querySelector('[data-tab=search]')!.textContent).toBe('Lookup');
  });
});

describe('search view', () => {
  it('prefills from the active tab and looks it up when the tab opens', async () => {
    chromeMock.activeTabUrl = 'https://www.github.com/anthropics';
    const spy = network();
    const { router, views } = await loadPopup();
    views.search.initSearch();
    await tick();
    expect((document.getElementById('q') as HTMLInputElement).value).toBe('www.github.com');
    expect(spy).not.toHaveBeenCalled(); // nothing is fetched until the tab is shown

    router.showTab('search');
    await until(() => document.querySelectorAll('#out section').length === 4);
    const titles = [...document.querySelectorAll('#out h2')].map(h => h.textContent);
    expect(titles).toEqual(['Domain · github.com', 'Popularity · github.com', 'DNS · www.github.com', 'IP · 140.82.121.4']);
    expect(document.getElementById('out')!.textContent).toContain('The rank refers to github.com');

    const links = [...document.querySelectorAll<HTMLAnchorElement>('#links a')];
    expect(links.map(a => a.textContent)).toContain('🔔 Watch this domain');
    expect(links[0]!.rel).toContain('noopener');
  });

  it('"watch" link jumps to the watchlist with the domain prefilled', async () => {
    network();
    const { router, views } = await loadPopup();
    await views.subs.initSubs();
    views.search.initSearch();
    router.showTab('search');
    await views.search.lookup('github.com');
    [...document.querySelectorAll<HTMLAnchorElement>('#links a')].at(-1)!.click();
    expect(document.getElementById('v-subs')!.hidden).toBe(false);
    expect((document.getElementById('addDomain') as HTMLInputElement).value).toBe('github.com');
  });

  it('IP lookup via the form', async () => {
    network();
    const { router, views } = await loadPopup();
    views.search.initSearch();
    router.showTab('search');
    (document.getElementById('q') as HTMLInputElement).value = ' 8.8.8.8 ';
    document.getElementById('searchForm')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await until(() => document.querySelector('#out h2')?.textContent === 'IP · 8.8.8.8');
    expect([...document.querySelectorAll('#links a')].map(a => a.textContent)).toEqual(['IP WHOIS (ARIN)', 'Shodan']);
  });

  it('shows the RDAP hint when WHOIS is unavailable, and a prompt for empty input', async () => {
    mockFetch([]);
    const { views } = await loadPopup();
    await views.search.lookup('nothing.zz');
    expect(document.getElementById('out')!.textContent).toContain('RDAP is not available for this zone. Open the full WHOIS');
    await views.search.lookup('   ');
    expect(document.getElementById('out')!.textContent).toBe('Enter a domain or IP.');
  });

  it('a stale lookup never overwrites a newer one', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => (release = r));
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (u.includes('slow.com')) await gate;
      return new Response(JSON.stringify(u.includes('rdap') ? rdapFixture() : {}));
    }));
    const { views } = await loadPopup();
    const slow = views.search.lookup('slow.com');
    await views.search.lookup('fast.com');
    release();
    await slow;
    expect(document.querySelector('#out h2')!.textContent).toBe('Domain · fast.com');
  });
});

describe('my IP view', () => {
  it('renders, caches and refreshes', async () => {
    const spy = network();
    const { router, views } = await loadPopup();
    views.myip.initMyIp();
    router.showTab('myip');
    await until(() => document.querySelector('#myip .bigip'));
    expect(document.querySelector('#myip .bigip')!.textContent).toBe('203.0.113.7');
    const calls = spy.mock.calls.length;

    await views.myip.loadMyIp();
    expect(spy.mock.calls.length).toBe(calls); // served from cache

    document.getElementById('myipRefresh')!.click();
    await until(() => spy.mock.calls.length > calls);
  });

  it('shows an error card when offline', async () => {
    mockFetch([]);
    const { views } = await loadPopup();
    await views.myip.loadMyIp();
    expect(document.querySelector('#myip .err')!.textContent).toBe('Could not determine your IP (no network?)');
  });
});

describe('watchlist view', () => {
  it('adds, lists, counts and rejects duplicates', async () => {
    mockFetch([[/rdap\.org\/domain\/example\.com$/, rdapFixture({ expires: new Date(Date.now() + 5 * 864e5).toISOString() })]]);
    const { router, views } = await loadPopup();
    await views.subs.initSubs();
    router.showTab('subs');
    await until(() => document.querySelector('#subsList .msg'));

    expect([...document.querySelectorAll<HTMLOptionElement>('#addU option')].map(o => o.textContent)).toEqual(['min', 'h', 'days']);
    const submit = () => {
      (document.getElementById('addDomain') as HTMLInputElement).value = 'https://example.com/';
      document.getElementById('addForm')!.dispatchEvent(new Event('submit', { cancelable: true }));
    };
    submit();
    await until(() => document.querySelector('#subsList section.sub'));
    await until(() => document.getElementById('subcount')!.textContent === '(1) ●');
    expect(document.getElementById('subcount')!.className).toBe('bad');

    submit();
    await until(() => document.getElementById('addErr')!.textContent === 'This domain is already in your watchlist');
  });

  it('saves the alert threshold, clamped', async () => {
    const { views } = await loadPopup();
    await views.subs.initSubs();
    const input = document.getElementById('warnDays') as HTMLInputElement;
    expect(input.value).toBe('30');
    input.value = '-4';
    input.dispatchEvent(new Event('change'));
    await until(() => (chromeMock.store.get('settings') as { warnDays: number } | undefined)?.warnDays === 30);
    input.value = '10';
    input.dispatchEvent(new Event('change'));
    await until(() => (chromeMock.store.get('settings') as { warnDays: number }).warnDays === 10);
  });

  it('editing the interval of a card updates storage', async () => {
    mockFetch([]);
    await chrome.storage.local.set({ 'sub:example.com': { domain: 'example.com', intervalMin: 1440, manualExpires: null, addedAt: 0, lastCheck: 1 } });
    const { views } = await loadPopup();
    await views.subs.initSubs();
    await views.subs.renderSubsList();
    const num = document.querySelector('#subsList input.num') as HTMLInputElement;
    const unit = document.querySelector('#subsList select') as HTMLSelectElement;
    num.value = '6';
    unit.value = 'h';
    unit.dispatchEvent(new Event('change'));
    await until(() => (chromeMock.store.get('sub:example.com') as { intervalMin: number }).intervalMin === 360);
  });
});

const noHooks = { onLangChange: () => {}, onReplayTour: () => {} };
const themeButtons = () => [...document.querySelectorAll<HTMLButtonElement>('#appearance [role=radio]')];

describe('settings view', () => {
  it('switches theme instantly and persists it; arrow keys move the selection', async () => {
    const { router, views } = await loadPopup();
    await views.settings.initSettings(noHooks);
    router.showTab('settings');
    expect(themeButtons().map(b => b.textContent)).toEqual(['System', 'Light', 'Dark']);
    themeButtons()[2]!.click();
    expect(document.documentElement.dataset.theme).toBe('dark');
    await until(() => (chromeMock.store.get('settings') as { theme: string } | undefined)?.theme === 'dark');
    expect(document.querySelector('#appearance [aria-checked=true]')!.textContent).toBe('Dark');

    themeButtons()[2]!.focus();
    themeButtons()[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(themeButtons()[0]);
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(themeButtons().map(b => b.tabIndex)).toEqual([0, -1, -1]);
  });

  it('changing the language saves it and asks the popup to reload', async () => {
    const { views } = await loadPopup();
    const onLangChange = vi.fn();
    await views.settings.initSettings({ ...noHooks, onLangChange });
    const sel = document.querySelector('#appearance select') as HTMLSelectElement;
    const names = [...sel.options].map(o => o.textContent);
    expect(names).toHaveLength(54);
    expect(names[0]).toBe('Browser language');
    expect(names).toEqual(expect.arrayContaining(['English', 'Русский', 'Українська', '日本語', 'العربية']));
    expect(sel.querySelector<HTMLOptionElement>('option[value=ar]')!.dir).toBe('rtl');
    sel.value = 'uk';
    sel.dispatchEvent(new Event('change'));
    await until(() => onLangChange.mock.calls.length);
    expect((chromeMock.store.get('settings') as { lang: string }).lang).toBe('uk');
    expect(document.getElementById('about')!.textContent).toContain('WHOIS Lookup · Version 2.0.0');
  });

  it('accessibility switches apply live and persist', async () => {
    const { views } = await loadPopup();
    await views.settings.initSettings(noHooks);
    const switches = [...document.querySelectorAll<HTMLInputElement>('#a11ySettings input[role=switch]')];
    expect(switches.map(i => i.labels?.[0]?.querySelector('.switch-label')?.textContent)).toEqual([
      'High contrast', 'Reduce motion', 'Wider text spacing', 'Highlight keyboard focus', 'Underline links',
    ]);
    switches[0]!.click();
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
    const size = [...document.querySelectorAll<HTMLButtonElement>('#a11ySettings [role=radio]')];
    size[2]!.click();
    expect(document.documentElement.getAttribute('data-font')).toBe('xlarge');
    await until(() => {
      const a = (chromeMock.store.get('settings') as { a11y?: { highContrast: boolean; fontSize: string } } | undefined)?.a11y;
      return a?.highContrast && a.fontSize === 'xlarge';
    });
  });

  it('replay button calls the hook', async () => {
    const { views } = await loadPopup();
    const onReplayTour = vi.fn();
    await views.settings.initSettings({ ...noHooks, onReplayTour });
    (document.getElementById('replayTour') as HTMLButtonElement).click();
    expect(onReplayTour).toHaveBeenCalledOnce();
  });
});

describe('tabs keyboard', () => {
  it('←/→/Home/End move between tabs with roving tabindex', async () => {
    const { router } = await loadPopup();
    router.showTab('myip');
    const tab = (n: string) => document.getElementById('tab-' + n) as HTMLButtonElement;
    const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    tab('myip').focus();
    press('ArrowRight');
    expect(document.activeElement).toBe(tab('search'));
    expect(document.getElementById('v-search')!.hidden).toBe(false);
    press('End');
    expect(document.activeElement).toBe(tab('settings'));
    press('ArrowRight');
    expect(document.activeElement).toBe(tab('myip'));
    press('ArrowLeft');
    expect(document.activeElement).toBe(tab('settings'));
    expect([...document.querySelectorAll<HTMLButtonElement>('[role=tab]')].map(b => b.tabIndex)).toEqual([-1, -1, -1, 0]);
  });
});
