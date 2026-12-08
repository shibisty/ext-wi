# WHOIS Lookup (Chrome / Firefox, MV3)

Public information about a domain, IP address or website: RDAP/WHOIS, DNS, hosting, ASN, geolocation,
a popularity estimate (Tranco) and a watchlist that tracks when domain registrations expire.

UI in 53 languages (the full Chrome Web Store locale set, including right-to-left Arabic, Persian and Hebrew), light / dark / system theme,
accessibility settings, and a welcome screen with a tour of the window on first install.

## Screenshots

Taken with the English UI and sample data (`npm run screenshots`).

| My IP | Lookup: domain and popularity |
|---|---|
| ![My IP: your public IP, provider, location and browser details](docs/screenshots/01-my-ip.png) | ![Lookup: RDAP/WHOIS and Tranco popularity for a domain](docs/screenshots/02-lookup.png) |
| **Lookup: DNS and hosting (dark theme)** | **Expiry watchlist** |
| ![Lookup in dark theme: DNS records and hosting IP](docs/screenshots/03-lookup-dns-dark.png) | ![Watchlist: domains sorted by expiry, the soonest highlighted in red](docs/screenshots/04-watchlist.png) |
| **Settings: theme, language, accessibility** | **First run: accessibility comes first** |
| ![Settings in dark theme: theme, language and accessibility switches](docs/screenshots/05-settings-dark.png) | ![First-run screen with accessibility options shown before anything else](docs/screenshots/06-first-run-accessibility.png) |
| **Tour of the window** | **High contrast + large text + strong focus** |
| ![Guided tour highlighting the lookup form, step 4 of 7](docs/screenshots/07-tour.png) | ![Watchlist with high contrast, large text and a thick yellow focus ring](docs/screenshots/08-high-contrast-large-text.png) |

## Features
- **My IP** — IPv4/IPv6, PTR, provider, ASN, geolocation and browser details; a warning when the browser time zone differs from the IP's time zone (a sign of a VPN or proxy).
- **Lookup** — RDAP/WHOIS (registrar, dates, statuses, NS, DNSSEC, abuse contact), DNS (A, AAAA, MX, NS, TXT), hosting by IP, Tranco rank with trend and a rough visits estimate, links to full WHOIS, ICANN Lookup, crt.sh and Wayback.
- **Watchlist** — scheduled background checks of domains, a change log (renewal, registrar, statuses, NS) and a red counter on the toolbar icon when an expiry date is close.
- **Accessibility** — text size (normal / large / extra large), high contrast (on top of the light or dark theme), reduced motion, wider text spacing, a strong keyboard focus ring and underlined links. Fully usable from the keyboard: ←/→ switch tabs, Enter/Space copies a value, and proper roles and labels for screen readers.
- **First run** — after install the toolbar icon shows a blue NEW badge. The first time the popup opens it shows the accessibility screen (pre-filled from the system contrast and motion settings), followed by a 7-step tour of the window. The tour can be replayed from ⚙ Settings.

## Languages
am, ar, bg, bn, ca, cs, da, de, el, en, en_GB, en_US, es, es_419, et, fa, fi, fil, fr, gu, he, hi, hr, hu, id, it, ja, kn, ko,
lt, lv, ml, mr, ms, nl, no, pl, pt_BR, pt_PT, ro, ru, sk, sl, sr, sv, sw, ta, te, th, tr, uk, vi, zh_CN, zh_TW.

The language follows the browser (with regional fallbacks such as es-MX → es_419, zh-HK → zh_TW, pt → pt_BR) and can be
changed in ⚙ Settings. Store descriptions in `_locales` are generated from the same files at build time.
Translations live in `src/shared/i18n/locales/*.json`; tests check every file for missing keys, placeholders, plural forms
and the 132-character store description limit.

## Requirements
Node.js 20+ (tested on 22 and 24).

## Commands
```bash
npm install            # once
npm run build          # dist/chrome and dist/firefox
npm run dev            # rebuild dist/chrome on changes (then click "Reload" on the extension)
npm test               # Vitest
npm run coverage       # coverage report in coverage/
npm run typecheck      # tsc for src and for the tests
npm run check          # typecheck + test + build
npm run zip            # also writes dist/whois-lookup-<version>-<chrome|firefox>.zip for the stores
npm run screenshots    # regenerate docs/screenshots (needs Chrome or Edge installed; set CHROME_PATH to override)
```

## Installing the built extension
**Chrome/Edge/Brave:** `chrome://extensions` → enable "Developer mode" → "Load unpacked" → select `dist/chrome`.
**Firefox:** `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on…" → select `dist/firefox/manifest.json`.
(A permanent Firefox install requires signing on addons.mozilla.org — upload the archive from `npm run zip`.)

To see the first-run screen again during development, remove the extension and load it again.

## Settings
The ⚙ tab holds the theme, language, accessibility options and "Show the tour again".
Watchlist entries and settings from earlier versions are picked up without migration; updating does not show the first-run screen.

Project structure is described in [ARCHITECTURE.md](ARCHITECTURE.md) (in Russian).
