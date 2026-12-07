import type { RdapDomain, RdapEntity } from '@/shared/api/rdap';

export const vcard = (fields: Array<[string, unknown]>): RdapEntity['vcardArray'] => [
  'vcard',
  fields.map(([k, v]): [string, unknown, string, unknown] => [k, {}, 'text', v]),
];

export function rdapFixture(over: Partial<{ expires: string; registrar: string; ns: string[]; status: string[] }> = {}): RdapDomain {
  return {
    ldhName: 'example.com',
    events: [
      { eventAction: 'registration', eventDate: '2010-05-01T00:00:00Z' },
      { eventAction: 'expiration', eventDate: over.expires ?? '2030-05-01T00:00:00Z' },
      { eventAction: 'last changed', eventDate: '2024-01-10T00:00:00Z' },
    ],
    status: over.status ?? ['client transfer prohibited'],
    nameservers: (over.ns ?? ['NS2.EXAMPLE.NET', 'ns1.example.net']).map(ldhName => ({ ldhName })),
    secureDNS: { delegationSigned: true },
    entities: [
      {
        roles: ['registrar'],
        vcardArray: vcard([['fn', over.registrar ?? 'Example Registrar, Inc.']]),
        entities: [{ roles: ['abuse'], vcardArray: vcard([['email', 'abuse@registrar.test']]) }],
      },
      { roles: ['registrant'], vcardArray: vcard([['org', 'REDACTED FOR PRIVACY']]) },
    ],
  };
}
