// Builders that turn API data into cards. Kept free of fetching so they are easy to test.

import type { DnsRecords } from '@/shared/api/dns';
import type { IpInfo, MyIp } from '@/shared/api/ip';
import type { DomainDetails } from '@/shared/api/rdap';
import type { RankPoint } from '@/shared/api/tranco';
import { fmt, t } from '@/shared/i18n';
import { ageParts, ANCHORS, daysLeft, estVisits, median, rankTrend, tierOf, visitsSpread } from '@/shared/stats';
import { el, makeCopyable, section, type Row } from './dom';

export function ageText(from: string, now: number | Date = Date.now()): string {
  const { years, months } = ageParts(from, now);
  return (years ? t('age.years', { n: years }) + ' ' : '') + t('age.months', { n: months });
}

export function expiryClass(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const left = daysLeft(iso, now);
  return left < 0 ? 'bad' : left < 30 ? 'warn' : '';
}

export function domainSection(domain: string, d: DomainDetails, now = Date.now()): HTMLElement {
  return section(t('domain.title', { domain }), [
    [t('domain.registrar'), d.registrar],
    [t('domain.owner'), d.owner],
    [t('domain.created'), d.created && `${fmt.date(d.created)} (${ageText(d.created, now)})`],
    [t('domain.updated'), fmt.date(d.changed)],
    [t('domain.expires'), fmt.date(d.expires), expiryClass(d.expires, now)],
    [t('domain.status'), d.status],
    [t('domain.dnssec'), d.dnssec == null ? null : t(d.dnssec ? 'domain.dnssecOn' : 'domain.dnssecOff')],
    [t('domain.ns'), d.ns],
    [t('domain.abuse'), d.abuse],
  ]);
}

export function dnsSection(r: DnsRecords): HTMLElement {
  return section(
    t('dns.title', { host: r.host }),
    Object.entries(r.records).map(([type, vals]): Row => [type, vals]),
  );
}

export function ipSection(j: IpInfo, title?: string): HTMLElement {
  const c = j.connection ?? {};
  return section(title ?? t('ip.title', { ip: j.ip }), [
    [t('ip.type'), j.type],
    [t('ip.country'), `${j.flag?.emoji ?? ''} ${j.country ?? ''}`.trim()],
    [t('ip.regionCity'), [j.region, j.city].filter(Boolean).join(', ')],
    [t('ip.timezone'), j.timezone?.id],
    [t('ip.asn'), c.asn ? 'AS' + c.asn : null],
    [t('ip.org'), c.org],
    [t('ip.isp'), c.isp],
    [t('ip.ispDomain'), c.domain],
    [t('ip.coords'), j.latitude != null ? `${j.latitude}, ${j.longitude}` : null],
  ]);
}

export function popularitySection(domain: string, series: readonly RankPoint[], original?: string): HTMLElement {
  const title = t('pop.title', { domain });
  const note = original && original !== domain ? t('pop.subdomainNote', { domain }) : null;

  if (!series.length) {
    return section(title, [
      [t('pop.rank'), t('pop.outOfTop')],
      [t('pop.visits'), t('pop.visitsBelow', { n: fmt.compact(ANCHORS.at(-1)![1]) })],
      [t('pop.note'), note],
    ]);
  }

  const ranks = series.map(r => r.rank);
  const last = series.at(-1)!;
  const med = Math.round(median(ranks));
  const trend = rankTrend(ranks);
  const trendRow: Row =
    trend === 'up' ? [t('pop.trend'), t('pop.trendUp'), 'ok']
    : trend === 'down' ? [t('pop.trend'), t('pop.trendDown'), 'warn']
    : [t('pop.trend'), trend ? t('pop.trendFlat') : null];
  const v = estVisits(med);
  const f = visitsSpread(med);
  const weak = med > 1e5;

  return section(title, [
    [t('pop.rank'), t('pop.rankValue', { rank: fmt.number(last.rank), date: fmt.date(last.date) ?? last.date })],
    [t('pop.median', { n: ranks.length }), fmt.number(med)],
    [t('pop.tier'), t('pop.tierValue', { n: fmt.number(tierOf(med)) })],
    trendRow,
    [t('pop.visits'), t('pop.visitsRange', { from: fmt.compact(v / f), to: fmt.compact(v * f) })],
    [t('pop.note'), t(weak ? 'pop.weak' : 'pop.anchored'), weak ? 'warn' : ''],
    [t('pop.domain'), note],
  ]);
}

// ---------- my IP ----------

export interface BrowserEnv {
  userAgent: string;
  platform?: string;
  languages: readonly string[];
  timeZone: string;
  screen: { width: number; height: number; dpr: number };
  cores?: number;
  memoryGb?: number;
  connection?: { effectiveType?: string; downlink?: number };
  doNotTrack: boolean;
}

export function readBrowserEnv(): BrowserEnv {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
    deviceMemory?: number;
    connection?: { effectiveType?: string; downlink?: number };
  };
  return {
    userAgent: nav.userAgent,
    platform: nav.userAgentData?.platform || nav.platform,
    languages: nav.languages?.length ? nav.languages : [nav.language],
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: { width: screen.width, height: screen.height, dpr: window.devicePixelRatio },
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    connection: nav.connection,
    doNotTrack: nav.doNotTrack === '1',
  };
}

export function browserRows(env: BrowserEnv, ipTz?: string): Row[] {
  const rows: Row[] = [
    ['User-Agent', env.userAgent],
    [t('br.platform'), env.platform],
    [t('br.language'), env.languages.join(', ')],
    [t('br.timezone'), env.timeZone],
  ];
  if (ipTz && ipTz !== env.timeZone) {
    rows.push([t('br.warning'), t('br.tzMismatch', { tz: env.timeZone, ipTz }), 'warn']);
  }
  const hw = [
    env.cores ? t('br.cores', { n: env.cores }) : null,
    env.memoryGb ? t('br.memory', { n: env.memoryGb }) : null,
  ].filter(Boolean).join(', ');
  const conn = env.connection
    ? [env.connection.effectiveType, env.connection.downlink ? t('br.mbps', { n: env.connection.downlink }) : null]
        .filter(Boolean).join(', ')
    : null;
  rows.push(
    [t('br.screen'), `${env.screen.width}×${env.screen.height} @${env.screen.dpr}x`],
    [t('br.hardware'), hw],
    [t('br.connection'), conn],
    [t('br.dnt'), t(env.doNotTrack ? 'common.on' : 'common.off')],
  );
  return rows;
}

export function myIpSections(d: MyIp, env: BrowserEnv): HTMLElement[] {
  const top = section(t('myip.yourIp'), [
    ['IPv4', d.ip4 ?? t('common.none')],
    ['IPv6', d.ip6 ?? t('common.none')],
    [t('myip.hostname'), d.ptr ?? t('myip.noPtr')],
  ]);
  const big = el('div', 'bigip', d.main);
  big.dir = 'ltr';
  makeCopyable(big, () => d.main);
  top.querySelector('h2')!.after(big);

  const blocks = [top];
  if (d.geo) blocks.push(ipSection(d.geo, t('myip.location')));
  blocks.push(section(t('myip.browser'), browserRows(env, d.geo?.timezone?.id)));
  return blocks;
}
