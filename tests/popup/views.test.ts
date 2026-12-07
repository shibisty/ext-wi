import { describe, expect, it } from 'vitest';
import { domainDetails } from '@/shared/api/rdap';
import { setLang } from '@/shared/i18n';
import { DEFAULT_SETTINGS } from '@/shared/settings';
import type { Subscription } from '@/shared/subs';
import { externalLinks } from '@/popup/views/search';
import { changeText, expiryText, subCard } from '@/popup/views/subs';
import {
  ageText, browserRows, domainSection, expiryClass, myIpSections, popularitySection, type BrowserEnv,
} from '@/popup/ui/sections';
import { rdapFixture } from '../helpers/fixtures';

const NOW = Date.UTC(2026, 0, 1);
const rows = (s: HTMLElement) =>
  Object.fromEntries([...s.querySelectorAll('.row')].map(r => [r.querySelector('.k')!.textContent, r.querySelector('.v')!.textContent]));

const env: BrowserEnv = {
  userAgent: 'UA',
  platform: 'Windows',
  languages: ['uk-UA', 'en'],
  timeZone: 'Europe/Kyiv',
  screen: { width: 1920, height: 1080, dpr: 1.25 },
  cores: 8,
  memoryGb: 8,
  connection: { effectiveType: '4g', downlink: 10 },
  doNotTrack: false,
};

describe('domain card', () => {
  it('age text and expiry colouring', () => {
    expect(ageText('2020-01-01T00:00:00Z', NOW)).toBe('6 yrs 0 mo');
    setLang('ru');
    expect(ageText('2025-07-01T00:00:00Z', NOW)).toBe('6 мес.');
    expect(expiryClass('2025-12-01', NOW)).toBe('bad');
    expect(expiryClass('2026-01-15', NOW)).toBe('warn');
    expect(expiryClass('2027-01-01', NOW)).toBe('');
    expect(expiryClass(null, NOW)).toBe('');
  });

  it('domainSection lists known fields only', () => {
    const r = rows(domainSection('example.com', domainDetails(rdapFixture()), NOW));
    expect(r).toMatchObject({ Registrar: 'Example Registrar, Inc.', DNSSEC: 'enabled', NS: 'ns1.example.net\nns2.example.net', Abuse: 'abuse@registrar.test' });
    expect(r).not.toHaveProperty('Owner');
  });
});

describe('popularity card', () => {
  it('outside the top 1M', () => {
    const r = rows(popularitySection('example.com', [], 'www.example.com'));
    expect(r['Tranco rank']).toBe('outside the top 1,000,000');
    expect(r.Note).toBe('The rank refers to example.com, not to the subdomain');
  });

  it('ranked domain with trend and visit range', () => {
    const series = Array.from({ length: 14 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, rank: i < 7 ? 2000 : 1000 }));
    const s = popularitySection('example.com', series);
    const r = rows(s);
    expect(r['Tranco rank']).toBe('1,000 (1/14/2026)');
    expect(r['Median, 14 days']).toBe('1,500');
    expect(r.Tier).toBe('top 10,000');
    expect(r.Trend).toBe('↑ rising');
    expect(r['Visits estimate']).toMatch(/^≈ .+ – .+ \/mo$/);
    expect(s.querySelector('.v.ok')).not.toBeNull();
  });
});

describe('my IP', () => {
  it('warns when browser and IP time zones differ', () => {
    const r = browserRows(env, 'Europe/Amsterdam');
    expect(r.find(x => x[2] === 'warn')?.[1]).toContain('Europe/Amsterdam');
    expect(browserRows(env, 'Europe/Kyiv').some(x => x[2] === 'warn')).toBe(false);
  });

  it('formats hardware with plurals', () => {
    setLang('ru');
    const hw = browserRows({ ...env, cores: 4 }).find(x => x[0] === 'Ядра / память');
    expect(hw?.[1]).toBe('4 ядра, ≥8 ГБ');
  });

  it('renders the big IP and location card', () => {
    const blocks = myIpSections(
      { geo: { success: true, ip: '203.0.113.7', country: 'Ukraine' }, ip4: '203.0.113.7', ip6: null, main: '203.0.113.7', ptr: null },
      env,
    );
    expect(blocks).toHaveLength(3);
    expect(blocks[0]!.querySelector('.bigip')!.textContent).toBe('203.0.113.7');
    expect(rows(blocks[0]!)).toMatchObject({ IPv6: 'none', Hostname: 'No PTR record found' });
  });
});

describe('search links', () => {
  it('domain vs IP links, encoded', () => {
    expect(externalLinks('example.com', false).map(l => l.label)).toEqual(['Full WHOIS', 'ICANN Lookup', 'crt.sh', 'Wayback']);
    expect(externalLinks('1.2.3.4', true)[1]!.url).toBe('https://www.shodan.io/host/1.2.3.4');
  });
});

describe('subscription card', () => {
  const base: Subscription = { domain: 'example.com', intervalMin: 120, manualExpires: null, addedAt: 0, lastCheck: 0 };

  it('change log renders structured and legacy entries', () => {
    expect(changeText({ t: 0, kind: 'expires', from: '2030-01-01T12:00:00Z', to: '2031-01-01T12:00:00Z', renewed: true })).toBe(
      'Expiry: 1/1/2030 → 1/1/2031 (renewed)',
    );
    expect(changeText({ t: 0, kind: 'registrar', from: null, to: 'R' })).toBe('Registrar: — → R');
    expect(changeText({ t: 0, text: 'Статусы: ok' })).toBe('Статусы: ok');
    setLang('uk');
    expect(changeText({ t: 0, kind: 'ns', to: null })).toBe('NS: —');
  });

  it('expiry text with plurals and manual marker', () => {
    setLang('ru');
    expect(expiryText({ ...base, expires: '2026-01-06T00:00:00Z' }, NOW)).toBe('06.01.2026 · осталось 5 дней');
    expect(expiryText({ ...base, manualExpires: '2025-12-31' }, NOW)).toBe('31.12.2025 · истёк 1 день назад (вручную)');
    expect(expiryText(base, NOW)).toBeNull();
  });

  it('hot card is marked, shows manual date input and interval controls', () => {
    const card = subCard({ ...base, manualExpires: '2026-01-05', lastCheck: NOW, error: { key: 'err.rdapUnavailable' } }, DEFAULT_SETTINGS, NOW);
    expect(card.querySelector('b.bad')!.textContent).toBe('● example.com');
    expect((card.querySelector('input[type=date]') as HTMLInputElement).value).toBe('2026-01-05');
    expect((card.querySelector('input.num') as HTMLInputElement).value).toBe('2');
    expect((card.querySelector('select') as HTMLSelectElement).value).toBe('h');
    expect(card.querySelector('.hint.bad')!.textContent).toBe('RDAP is not available for this zone');
  });

  it('remove button deletes the subscription', async () => {
    await chrome.storage.local.set({ 'sub:example.com': base });
    const card = subCard(base, DEFAULT_SETTINGS, NOW);
    (card.querySelector('[aria-label="Remove subscription: example.com"]') as HTMLButtonElement).click();
    await new Promise(r => setTimeout(r));
    expect(chromeMock.store.has('sub:example.com')).toBe(false);
  });
});
