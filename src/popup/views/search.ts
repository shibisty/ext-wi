import { dnsRecords } from '@/shared/api/dns';
import { lookupIp } from '@/shared/api/ip';
import { domainDetails, rdapDomain } from '@/shared/api/rdap';
import { trancoRanks } from '@/shared/api/tranco';
import { isIp } from '@/shared/domain';
import { AppError, errorText } from '@/shared/errors';
import { t } from '@/shared/i18n';
import { cached } from '@/shared/storage';
import { onShow, showTab } from '../router';
import { $, el, errBlock, message } from '../ui/dom';
import { dnsSection, domainSection, ipSection, popularitySection } from '../ui/sections';
import { prefillSubscription } from './subs';

let pendingQuery: string | null = null;
let seq = 0;

export interface ExternalLink {
  label: string;
  url: string;
}

export function externalLinks(q: string, ip: boolean): ExternalLink[] {
  const e = encodeURIComponent(q);
  return ip
    ? [
        { label: t('link.arin'), url: 'https://search.arin.net/rdap/?query=' + e },
        { label: 'Shodan', url: 'https://www.shodan.io/host/' + e },
      ]
    : [
        { label: t('link.fullWhois'), url: 'https://who.is/whois/' + e },
        { label: t('link.icann'), url: 'https://lookup.icann.org/en/lookup?name=' + e },
        { label: 'crt.sh', url: 'https://crt.sh/?q=' + e },
        { label: 'Wayback', url: 'https://web.archive.org/web/*/' + q },
      ];
}

function renderLinks(q: string, ip: boolean): void {
  const box = $('#links');
  const nodes: HTMLElement[] = externalLinks(q, ip).map(({ label, url }) => {
    const a = el('a', null, label);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  });
  if (!ip) {
    const watch = el('a', null, t('link.watch'));
    watch.href = '#';
    watch.addEventListener('click', e => {
      e.preventDefault();
      showTab('subs');
      prefillSubscription(q);
    });
    nodes.push(watch);
  }
  box.replaceChildren(...nodes);
}

const settled = <T>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : undefined);

export async function lookup(raw: string): Promise<void> {
  const q = raw.trim().toLowerCase();
  const out = $('#out');
  $('#links').replaceChildren();
  if (!q) {
    out.replaceChildren(message(t('search.prompt')));
    return;
  }
  out.replaceChildren(message(t('common.loading')));
  out.setAttribute('aria-busy', 'true');
  const my = ++seq;
  try {
    await runLookup(q, my, out);
  } finally {
    if (my === seq) out.removeAttribute('aria-busy');
  }
}

async function runLookup(q: string, my: number, out: HTMLElement): Promise<void> {
  const blocks: HTMLElement[] = [];

  if (isIp(q)) {
    try {
      blocks.push(ipSection(await lookupIp(q)));
    } catch (e) {
      blocks.push(errBlock('IP', e));
    }
    if (my !== seq) return;
    out.replaceChildren(...blocks);
    renderLinks(q, true);
    return;
  }

  const [rdap, dnsR] = await Promise.allSettled([rdapDomain(q), dnsRecords(q)]);
  const reg = settled(rdap)?.domain ?? q.split('.').slice(-2).join('.');
  const address = settled(dnsR)?.address ?? null;
  const [pop, ipR] = await Promise.allSettled([
    cached('tranco:' + reg, () => trancoRanks(reg)),
    address ? lookupIp(address) : Promise.reject(new AppError('err.noAddress')),
  ]);
  if (my !== seq) return; // a newer lookup has started

  blocks.push(
    rdap.status === 'fulfilled'
      ? domainSection(rdap.value.domain, domainDetails(rdap.value.data))
      : errBlock(t('whois.title'), t('err.rdapHint', { msg: errorText(rdap.reason) })),
  );
  blocks.push(pop.status === 'fulfilled' ? popularitySection(reg, pop.value, q) : errBlock(t('pop.section'), pop.reason));
  blocks.push(dnsR.status === 'fulfilled' ? dnsSection(dnsR.value) : errBlock('DNS', dnsR.reason));
  if (address) blocks.push(ipR.status === 'fulfilled' ? ipSection(ipR.value) : errBlock('IP', ipR.reason));
  out.replaceChildren(...blocks);
  renderLinks(settled(rdap)?.domain ?? q, false);
}

function startPending(): void {
  if (!pendingQuery) return;
  const q = pendingQuery;
  pendingQuery = null;
  void lookup(q);
}

/** Pre-fills the search with the active tab's host; the lookup itself runs when the tab is opened. */
async function prefillFromActiveTab(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const u = new URL(tab?.url ?? '');
    if (/^https?:$/.test(u.protocol)) {
      $<HTMLInputElement>('#q').value = u.hostname;
      pendingQuery = u.hostname;
      if (!$('#v-search').hidden) startPending();
      return;
    }
  } catch {
    /* no tab / restricted URL */
  }
  $('#out').replaceChildren(message(t('search.prompt')));
}

export function initSearch(): void {
  $('#searchForm').addEventListener('submit', e => {
    e.preventDefault();
    pendingQuery = null;
    void lookup($<HTMLInputElement>('#q').value);
  });
  onShow('search', startPending);
  void prefillFromActiveTab();
}
