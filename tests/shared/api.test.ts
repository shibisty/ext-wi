import { describe, expect, it } from 'vitest';
import { dns, dnsRecords } from '@/shared/api/dns';
import { gatherMyIp, lookupIp } from '@/shared/api/ip';
import { domainDetails, parseRdap, rdapDomain, vcardField } from '@/shared/api/rdap';
import { medianRank, trancoRanks } from '@/shared/api/tranco';
import { AppError, errorText } from '@/shared/errors';
import { getJSON } from '@/shared/net';
import { mockFetch, Reply, urls } from '../helpers/fetch';
import { rdapFixture, vcard } from '../helpers/fixtures';

describe('getJSON', () => {
  it('maps HTTP and network failures to AppErrors', async () => {
    mockFetch([['/500', new Reply(500)], ['/down', new TypeError('Failed to fetch')]]);
    await expect(getJSON('https://x.test/500')).rejects.toMatchObject({ key: 'err.http', params: { status: 500 } });
    await expect(getJSON('https://x.test/down')).rejects.toMatchObject({ key: 'err.network' });
  });
  it('maps a timeout', async () => {
    mockFetch([['', Object.assign(new Error('t'), { name: 'TimeoutError' })]]);
    await expect(getJSON('https://x.test')).rejects.toMatchObject({ key: 'err.timeout' });
  });
});

describe('RDAP', () => {
  it('vcardField reads strings and arrays', () => {
    const e = { vcardArray: vcard([['fn', 'Name'], ['adr', ['', 'Street', null, 'City']], ['email', '']]) };
    expect(vcardField(e, 'fn')).toBe('Name');
    expect(vcardField(e, 'adr')).toBe('Street, City');
    expect(vcardField(e, 'email')).toBeNull();
    expect(vcardField(undefined, 'fn')).toBeNull();
  });

  it('parseRdap extracts the tracked snapshot with sorted lowercase NS', () => {
    expect(parseRdap(rdapFixture())).toEqual({
      created: '2010-05-01T00:00:00Z',
      expires: '2030-05-01T00:00:00Z',
      changed: '2024-01-10T00:00:00Z',
      registrar: 'Example Registrar, Inc.',
      status: ['client transfer prohibited'],
      ns: ['ns1.example.net', 'ns2.example.net'],
    });
  });

  it('domainDetails hides privacy-redacted owners and finds abuse contact', () => {
    const d = domainDetails(rdapFixture());
    expect(d.owner).toBeNull();
    expect(d.abuse).toBe('abuse@registrar.test');
    expect(d.dnssec).toBe(true);
    expect(domainDetails({}).dnssec).toBeNull();
  });

  it('rdapDomain strips subdomains until a registered domain answers', async () => {
    const spy = mockFetch([[/\/domain\/example\.com$/, rdapFixture()]]);
    const r = await rdapDomain('a.b.example.com');
    expect(r.domain).toBe('example.com');
    expect(urls(spy)).toEqual([
      'https://rdap.org/domain/a.b.example.com',
      'https://rdap.org/domain/b.example.com',
      'https://rdap.org/domain/example.com',
    ]);
  });

  it('rdapDomain fails with a translatable error', async () => {
    mockFetch([]);
    const err = await rdapDomain('x.unknown').catch(e => e);
    expect(err).toBeInstanceOf(AppError);
    expect(errorText(err)).toBe('RDAP is not available for this zone');
  });
});

describe('DNS', () => {
  it('filters answers by type and strips TXT quotes', async () => {
    mockFetch([['type=TXT', { Answer: [{ type: 5, data: 'cname.' }, { type: 16, data: '"v=spf1 -all"' }] }]]);
    expect(await dns('example.com', 'TXT')).toEqual(['v=spf1 -all']);
  });

  it('dnsRecords tolerates partial failures and picks the first address', async () => {
    mockFetch([
      ['type=AAAA', { Answer: [{ type: 28, data: '2001:db8::1' }] }],
      ['type=A&', new Reply(500)],
      [/type=A$/, new Reply(500)],
      ['type=MX', { Answer: [{ type: 15, data: '10 mx.example.com.' }] }],
      ['', {}],
    ]);
    const r = await dnsRecords('example.com');
    expect(r.records.A).toBeNull();
    expect(r.records.MX).toEqual(['10 mx.example.com.']);
    expect(r.records.NS).toEqual([]);
    expect(r.address).toBe('2001:db8::1');
  });
});

describe('IP', () => {
  it('lookupIp passes through the service message or a generic error', async () => {
    mockFetch([['1.1.1.1', { success: true, ip: '1.1.1.1' }], ['9.9.9.9', { success: false, message: 'Reserved range' }], ['', { success: false }]]);
    expect((await lookupIp('1.1.1.1')).ip).toBe('1.1.1.1');
    await expect(lookupIp('9.9.9.9')).rejects.toThrow('Reserved range');
    await expect(lookupIp('8.8.8.8')).rejects.toMatchObject({ key: 'err.ipNotFound' });
  });

  it('gatherMyIp combines sources and resolves PTR', async () => {
    mockFetch([
      ['https://ipwho.is/', { success: true, ip: '203.0.113.7', timezone: { id: 'Europe/Kyiv' } }],
      ['api.ipify.org', { ip: '203.0.113.7' }],
      ['api6.ipify.org', new Reply(500)],
      ['7.113.0.203.in-addr.arpa', { Answer: [{ type: 12, data: 'host.example.net.' }] }],
    ]);
    expect(await gatherMyIp()).toMatchObject({ ip4: '203.0.113.7', ip6: null, main: '203.0.113.7', ptr: 'host.example.net' });
  });

  it('gatherMyIp fails when nothing answers', async () => {
    mockFetch([]);
    await expect(gatherMyIp()).rejects.toMatchObject({ key: 'err.noIp' });
  });
});

describe('Tranco', () => {
  it('drops nulls, sorts by date, computes median', async () => {
    mockFetch([['tranco', { ranks: [{ date: '2026-01-03', rank: 30 }, { date: '2026-01-01', rank: 10 }, { date: '2026-01-02', rank: null }] }]]);
    const s = await trancoRanks('example.com');
    expect(s.map(x => x.date)).toEqual(['2026-01-01', '2026-01-03']);
    expect(medianRank(s)).toBe(20);
    expect(medianRank([])).toBeNull();
  });
});
