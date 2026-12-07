import { getJSON } from '../net';

export const DNS_TYPES = { A: 1, NS: 2, PTR: 12, MX: 15, TXT: 16, AAAA: 28 } as const;
export type DnsType = keyof typeof DNS_TYPES;

interface DohResponse {
  Answer?: Array<{ type: number; data: string }>;
}

/** DNS over HTTPS via dns.google. Returns record data of the requested type only (CNAMEs skipped). */
export async function dns(name: string, type: DnsType): Promise<string[]> {
  const j = await getJSON<DohResponse>(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`);
  return (j.Answer ?? []).filter(a => a.type === DNS_TYPES[type]).map(a => a.data.replace(/^"|"$/g, ''));
}

export const LOOKUP_TYPES: readonly DnsType[] = ['A', 'AAAA', 'MX', 'NS', 'TXT'];

export interface DnsRecords {
  host: string;
  records: Partial<Record<DnsType, string[] | null>>;
  /** First A (or AAAA) address — used to look up hosting. */
  address: string | null;
}

export async function dnsRecords(host: string): Promise<DnsRecords> {
  const res = await Promise.allSettled(LOOKUP_TYPES.map(tp => dns(host, tp)));
  const records: DnsRecords['records'] = {};
  LOOKUP_TYPES.forEach((tp, i) => {
    const r = res[i]!;
    records[tp] = r.status === 'fulfilled' ? r.value : null;
  });
  return { host, records, address: records.A?.[0] ?? records.AAAA?.[0] ?? null };
}
