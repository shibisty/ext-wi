// Pure helpers for hosts, domains and IP addresses.

export const isIPv4 = (s: string): boolean =>
  /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(o => Number(o) <= 255);

export const isIPv6 = (s: string): boolean => s.includes(':') && /^[0-9a-f:.]+$/i.test(s);

export const isIp = (s: string): boolean => isIPv4(s) || isIPv6(s);

/** "https://www.Example.com./path" → "example.com" */
export function normalizeDomain(input: unknown): string {
  let s = String(input ?? '').trim().toLowerCase();
  try {
    s = new URL(s.includes('://') ? s : 'http://' + s).hostname;
  } catch {
    /* keep as is */
  }
  return s.replace(/^www\./, '').replace(/\.$/, '');
}

export const isValidDomain = (s: string): boolean => /^[^\s.]+(\.[^\s.]+)+$/.test(s);

/**
 * Candidate registrable domains, longest first: a.b.example.com → [a.b.example.com, b.example.com, example.com].
 * Used instead of the Public Suffix List — RDAP itself tells which one is registered.
 */
export function registrableCandidates(host: string): string[] {
  const parts = host.split('.');
  const out: string[] = [];
  for (let i = 0; i <= parts.length - 2; i++) out.push(parts.slice(i).join('.'));
  return out;
}

/** "2001:db8::1" → 32 hex digits without separators. */
export function expandV6(ip: string): string {
  const [a = '', b = ''] = ip.split('::');
  const A = a ? a.split(':') : [];
  const B = b ? b.split(':') : [];
  const fill = ip.includes('::') ? 8 - A.length - B.length : 0;
  return [...A, ...Array<string>(fill).fill('0'), ...B].map(x => x.padStart(4, '0')).join('');
}

/** Reverse-DNS name for an IP: 1.2.3.4 → 4.3.2.1.in-addr.arpa */
export function ptrName(ip: string): string {
  if (isIPv4(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  return expandV6(ip).split('').reverse().join('.') + '.ip6.arpa';
}
