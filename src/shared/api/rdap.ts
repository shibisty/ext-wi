import { registrableCandidates } from '../domain';
import { AppError } from '../errors';
import { getJSON } from '../net';

// Minimal subset of RFC 9083 that the extension reads.
export interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, Array<[string, unknown, string, unknown]>];
  entities?: RdapEntity[];
}
export interface RdapDomain {
  ldhName?: string;
  events?: Array<{ eventAction: string; eventDate: string }>;
  entities?: RdapEntity[];
  status?: string[];
  nameservers?: Array<{ ldhName?: string }>;
  secureDNS?: { delegationSigned?: boolean };
}

export const RDAP_BASE = 'https://rdap.org/domain/';

/** Strips subdomains until RDAP finds the registered domain. */
export async function rdapDomain(host: string): Promise<{ domain: string; data: RdapDomain }> {
  for (const d of registrableCandidates(host)) {
    try {
      return { domain: d, data: await getJSON<RdapDomain>(RDAP_BASE + d) };
    } catch {
      /* try the parent */
    }
  }
  throw new AppError('err.rdapUnavailable');
}

export function vcardField(entity: RdapEntity | undefined, name: string): string | null {
  const f = entity?.vcardArray?.[1]?.find(x => x[0] === name);
  if (!f) return null;
  const v = f[3];
  if (Array.isArray(v)) return v.filter(Boolean).join(', ') || null;
  return v == null || v === '' ? null : String(v);
}

const findRole = (list: RdapEntity[] | undefined, role: string) => list?.find(e => e.roles?.includes(role));
const eventDate = (j: RdapDomain, action: string) => j.events?.find(e => e.eventAction === action)?.eventDate ?? null;

/** The fields tracked by subscriptions; compared between checks to detect changes. */
export interface DomainSnapshot {
  created: string | null;
  expires: string | null;
  changed: string | null;
  registrar: string | null;
  status: string[];
  ns: string[];
}

export function parseRdap(j: RdapDomain): DomainSnapshot {
  return {
    created: eventDate(j, 'registration'),
    expires: eventDate(j, 'expiration'),
    changed: eventDate(j, 'last changed'),
    registrar: vcardField(findRole(j.entities, 'registrar'), 'fn'),
    status: j.status ?? [],
    ns: (j.nameservers ?? []).map(n => n.ldhName?.toLowerCase()).filter((x): x is string => !!x).sort(),
  };
}

/** Everything the lookup view shows about a domain. */
export interface DomainDetails extends DomainSnapshot {
  owner: string | null;
  abuse: string | null;
  dnssec: boolean | null;
}

export function domainDetails(j: RdapDomain): DomainDetails {
  const registrar = findRole(j.entities, 'registrar');
  const registrant = findRole(j.entities, 'registrant');
  const org = vcardField(registrant, 'org') ?? vcardField(registrant, 'fn');
  return {
    ...parseRdap(j),
    owner: org && !/redacted|privacy/i.test(org) ? org : null,
    abuse: vcardField(findRole(registrar?.entities, 'abuse'), 'email'),
    dnssec: j.secureDNS ? !!j.secureDNS.delegationSigned : null,
  };
}
