// Preview-only stand-in for the WebExtension API and the network, used by capture.mjs.
// Every value below is SAMPLE DATA for screenshots — nothing is fetched from real services.
(() => {
  const q = new URLSearchParams(location.search);
  const DAY = 864e5;
  const now = Date.now();
  const iso = d => new Date(d).toISOString();

  const settings = {
    warnDays: 30,
    theme: q.get('theme') || 'light',
    lang: q.get('lang') || 'en',
    a11y: JSON.parse(q.get('a11y') || '{}'),
  };

  const store = { settings };
  if (q.get('onboarding')) store.onboarding = q.get('onboarding');
  if (q.get('subs') !== '0') {
    Object.assign(store, {
      'sub:example.com': {
        domain: 'example.com', intervalMin: 1440, manualExpires: null, addedAt: now - 90 * DAY, lastCheck: now - 2 * 3600e3,
        expires: iso(now + 12 * DAY), registrar: 'Example Registrar, Inc.', rank: 1520,
        changes: [{ t: now - 3 * DAY, kind: 'ns', to: 'a.iana-servers.net, b.iana-servers.net' }],
      },
      'sub:example.org': {
        domain: 'example.org', intervalMin: 360, manualExpires: null, addedAt: now - 30 * DAY, lastCheck: now - 40 * 60e3,
        expires: iso(now + 214 * DAY), registrar: 'Sample Registrar LLC', rank: 48210,
        changes: [{ t: now - 20 * DAY, kind: 'expires', from: iso(now - 151 * DAY), to: iso(now + 214 * DAY), renewed: true }],
      },
      'sub:example.net': {
        domain: 'example.net', intervalMin: 60, manualExpires: iso(now + 75 * DAY).slice(0, 10), addedAt: now - 5 * DAY,
        lastCheck: now - 15 * 60e3, error: { key: 'err.rdapUnavailable' },
      },
    });
  }

  const listeners = [];
  const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  window.chrome = {
    storage: {
      local: {
        get: async k =>
          k == null ? clone(store) : Object.fromEntries([].concat(k).filter(x => x in store).map(x => [x, clone(store[x])])),
        set: async o => {
          const ch = {};
          for (const [k, v] of Object.entries(o)) { ch[k] = { oldValue: store[k], newValue: v }; store[k] = clone(v); }
          listeners.forEach(l => l(ch, 'local'));
        },
        remove: async k => { [].concat(k).forEach(x => delete store[x]); },
      },
      onChanged: { addListener: l => listeners.push(l) },
    },
    runtime: { getManifest: () => ({ version: q.get('version') || '2.1.0' }) },
    tabs: { query: async () => [{ url: q.get('url') || 'https://www.example.com/' }] },
    i18n: { getUILanguage: () => 'en-US' },
  };

  // Deterministic "system" preferences for reproducible shots.
  const media = { dark: settings.theme === 'dark' };
  window.matchMedia = query => ({
    matches: query.includes('prefers-color-scheme: dark') ? media.dark : false,
    media: query, addEventListener() {}, removeEventListener() {},
  });

  const trancoSeries = Array.from({ length: 30 }, (_, i) => ({
    date: iso(now - (30 - i) * DAY).slice(0, 10),
    rank: Math.round(1900 - i * 18 + (i % 3) * 25),
  }));

  const rdap = {
    ldhName: 'example.com',
    events: [
      { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
      { eventAction: 'expiration', eventDate: iso(now + 12 * DAY) },
      { eventAction: 'last changed', eventDate: iso(now - 120 * DAY) },
    ],
    status: ['client delete prohibited', 'client transfer prohibited', 'client update prohibited'],
    nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }, { ldhName: 'B.IANA-SERVERS.NET' }],
    secureDNS: { delegationSigned: true },
    entities: [{
      roles: ['registrar'],
      vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar, Inc.']]],
      entities: [{ roles: ['abuse'], vcardArray: ['vcard', [['email', {}, 'text', 'abuse@registrar.example']]] }],
    }],
  };

  const dns = {
    A: [{ type: 1, data: '198.51.100.14' }],
    AAAA: [{ type: 28, data: '2001:db8:85a3::8a2e:370:7334' }],
    MX: [{ type: 15, data: '0 .' }],
    NS: [{ type: 2, data: 'a.iana-servers.net.' }, { type: 2, data: 'b.iana-servers.net.' }],
    TXT: [{ type: 16, data: '"v=spf1 -all"' }],
    PTR: [{ type: 12, data: 'host-203-0-113-7.isp.example.' }],
  };

  const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async input => {
    const u = String(input);
    if (u.includes('api.ipify.org')) return J({ ip: '203.0.113.7' });
    if (u.includes('api6.ipify.org')) return J({ ip: '2001:db8:4f2a::17' });
    if (u === 'https://ipwho.is/') {
      return J({
        success: true, ip: '203.0.113.7', type: 'IPv4', country: 'Netherlands', flag: { emoji: '🇳🇱' }, region: 'North Holland',
        city: 'Amsterdam', timezone: { id: 'Europe/Amsterdam' }, latitude: 52.37, longitude: 4.9,
        connection: { asn: 64500, org: 'Example Broadband', isp: 'Example ISP B.V.', domain: 'isp.example' },
      });
    }
    if (u.startsWith('https://ipwho.is/')) {
      return J({
        success: true, ip: '198.51.100.14', type: 'IPv4', country: 'United States', flag: { emoji: '🇺🇸' }, region: 'California',
        city: 'Los Angeles', timezone: { id: 'America/Los_Angeles' }, latitude: 34.05, longitude: -118.24,
        connection: { asn: 64496, org: 'Example Hosting', isp: 'Example CDN, Inc.', domain: 'cdn.example' },
      });
    }
    if (u.includes('rdap.org/domain/example.com')) return J(rdap);
    if (u.includes('rdap.org')) return J({}, 404);
    if (u.includes('tranco-list.eu')) return J({ ranks: trancoSeries });
    if (u.includes('dns.google')) {
      const type = new URL(u).searchParams.get('type');
      return J({ Answer: dns[type] || [] });
    }
    return J({}, 404);
  };

  // Fixed browser facts so the "Browser" card looks the same on every machine.
  const nav = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36',
    platform: 'Win32', languages: ['en-US', 'en'], hardwareConcurrency: 8, deviceMemory: 8,
    connection: { effectiveType: '4g', downlink: 10 }, doNotTrack: null,
  };
  for (const [k, v] of Object.entries(nav)) {
    try { Object.defineProperty(navigator, k, { get: () => v, configurable: true }); } catch {}
  }
  try { Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'Windows' }), configurable: true }); } catch {}
  try { Object.defineProperty(navigator, 'clipboard', { get: () => ({ writeText: async () => {} }), configurable: true }); } catch {}
  const tz = Intl.DateTimeFormat.prototype.resolvedOptions;
  Intl.DateTimeFormat.prototype.resolvedOptions = function () { return { ...tz.call(this), timeZone: 'Europe/Kyiv' }; };
})();
