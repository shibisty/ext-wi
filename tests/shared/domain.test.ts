import { describe, expect, it } from 'vitest';
import {
  expandV6, isIp, isIPv4, isIPv6, isValidDomain, normalizeDomain, ptrName, registrableCandidates,
} from '@/shared/domain';

describe('IP detection', () => {
  it.each(['1.2.3.4', '255.255.255.255', '0.0.0.0'])('%s is IPv4', ip => expect(isIPv4(ip)).toBe(true));
  it.each(['256.1.1.1', '1.2.3', 'example.com', '1.2.3.4.5'])('%s is not IPv4', ip => expect(isIPv4(ip)).toBe(false));
  it('detects IPv6', () => {
    expect(isIPv6('2001:db8::1')).toBe(true);
    expect(isIPv6('::ffff:1.2.3.4')).toBe(true);
    expect(isIPv6('example.com')).toBe(false);
  });
  it('isIp covers both families', () => {
    expect(isIp('8.8.8.8')).toBe(true);
    expect(isIp('::1')).toBe(true);
    expect(isIp('google.com')).toBe(false);
  });
});

describe('normalizeDomain', () => {
  it.each([
    ['Example.COM', 'example.com'],
    ['https://www.example.com/path?q=1', 'example.com'],
    ['  www.sub.example.org.  ', 'sub.example.org'],
    ['example.com:8080', 'example.com'],
    [null, ''],
  ])('%s → %s', (input, out) => expect(normalizeDomain(input)).toBe(out));
});

describe('isValidDomain', () => {
  it('needs at least two labels and no spaces', () => {
    expect(isValidDomain('example.com')).toBe(true);
    expect(isValidDomain('a.b.c')).toBe(true);
    expect(isValidDomain('localhost')).toBe(false);
    expect(isValidDomain('bad domain.com')).toBe(false);
    expect(isValidDomain('.com')).toBe(false);
  });
});

describe('registrableCandidates', () => {
  it('lists parents longest first, down to two labels', () => {
    expect(registrableCandidates('a.b.example.co.uk')).toEqual(['a.b.example.co.uk', 'b.example.co.uk', 'example.co.uk', 'co.uk']);
    expect(registrableCandidates('example.com')).toEqual(['example.com']);
  });
});

describe('reverse DNS', () => {
  it('expands IPv6', () => {
    expect(expandV6('2001:db8::1')).toBe('20010db8000000000000000000000001');
    expect(expandV6('::1')).toBe('0'.repeat(31) + '1');
    expect(expandV6('1:2:3:4:5:6:7:8')).toBe('00010002000300040005000600070008');
  });
  it('builds PTR names', () => {
    expect(ptrName('1.2.3.4')).toBe('4.3.2.1.in-addr.arpa');
    expect(ptrName('2001:db8::1')).toBe('1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa');
  });
});
