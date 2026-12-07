// Renders README screenshots from the built popup (dist/chrome) with sample data.
//   npm run screenshots
// Uses an installed Chrome or Edge via playwright-core (no browser download).
// Override the browser with CHROME_PATH=/path/to/chrome.
import { createReadStream, existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist', 'chrome');
const outDir = join(root, 'docs', 'screenshots');

if (!existsSync(join(dist, 'popup.html'))) {
  console.error('dist/chrome is missing — run `npm run build:chrome` first.');
  process.exit(1);
}

/** Each shot: query for the shim, then optional steps inside the page. */
const SHOTS = [
  { file: '01-my-ip.png', query: { theme: 'light' }, tab: 'myip' },
  { file: '02-lookup.png', query: { theme: 'light' }, tab: 'search', wait: '#out section:nth-of-type(4)' },
  { file: '03-lookup-dns-dark.png', query: { theme: 'dark' }, tab: 'search', wait: '#out section:nth-of-type(4)', scrollTo: '#out section:nth-of-type(3)' },
  { file: '04-watchlist.png', query: { theme: 'light' }, tab: 'subs' },
  { file: '05-settings-dark.png', query: { theme: 'dark' }, tab: 'settings' },
  { file: '06-first-run-accessibility.png', query: { theme: 'light', onboarding: 'welcome', subs: '0' }, wait: '#welcome' },
  { file: '07-tour.png', query: { theme: 'light', onboarding: 'tour', subs: '0' }, wait: '#tour', tourNext: 3 },
  {
    file: '08-high-contrast-large-text.png',
    query: { theme: 'dark', a11y: JSON.stringify({ fontSize: 'large', highContrast: true, strongFocus: true, underlineLinks: true }) },
    tab: 'subs',
    scrollTo: '#subsList',
    focus: '#subsList input.num',
  },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

async function main() {
  const site = await mkdtemp(join(tmpdir(), 'whois-shots-'));
  await cp(dist, site, { recursive: true });
  await cp(join(root, 'scripts', 'screenshots', 'demo-shim.js'), join(site, 'demo-shim.js'));
  const html = await readFile(join(site, 'popup.html'), 'utf8');
  await writeFile(join(site, 'popup.html'), html.replace('<head>', '<head>\n  <script src="./demo-shim.js"></script>'));

  const server = createServer((req, res) => {
    const path = join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!path.startsWith(site) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/popup.html`;

  const browser = await launch();
  await mkdir(outDir, { recursive: true });
  try {
    for (const shot of SHOTS) {
      const scale = shot.query.a11y?.includes('xlarge') ? 1.3 : shot.query.a11y?.includes('large') ? 1.15 : 1;
      const page = await browser.newPage({
        viewport: { width: Math.round(420 * scale), height: 580 },
        deviceScaleFactor: 2,
        colorScheme: shot.query.theme === 'dark' ? 'dark' : 'light',
        locale: 'en-US',
      });
      await page.goto(`${base}?${new URLSearchParams(shot.query)}`);
      await page.waitForSelector('#tabs [aria-selected=true]');
      if (shot.tab) await page.click(`[data-tab=${shot.tab}]`);
      if (shot.wait) await page.waitForSelector(shot.wait);
      for (let i = 0; i < (shot.tourNext ?? 0); i++) await page.click('.tour-card .actions button:last-child');
      if (shot.scrollTo) {
        await page.locator(shot.scrollTo).evaluate(e => {
          const nav = document.querySelector('nav');
          const delta = e.getBoundingClientRect().top - (nav?.offsetHeight ?? 0) - 8;
          for (const s of [document.body, document.scrollingElement]) {
            const before = s.scrollTop;
            s.scrollTop += delta;
            if (s.scrollTop !== before) break;
          }
        });
      }
      if (shot.focus) {
        await page.keyboard.press('Tab'); // switch the browser into keyboard-focus mode
        await page.focus(shot.focus);
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(outDir, shot.file) });
      await page.close();
      console.log(`✓ docs/screenshots/${shot.file}`);
    }
  } finally {
    await browser.close();
    server.close();
    await rm(site, { recursive: true, force: true });
  }
}

async function launch() {
  const attempts = process.env.CHROME_PATH
    ? [{ executablePath: process.env.CHROME_PATH }]
    : [{ channel: 'chrome' }, { channel: 'msedge' }, { executablePath: '/usr/bin/google-chrome' }, { executablePath: '/usr/bin/chromium' }];
  for (const opts of attempts) {
    try {
      return await chromium.launch(opts);
    } catch {
      /* try the next one */
    }
  }
  throw new Error('No Chrome/Edge found. Install one or set CHROME_PATH.');
}

await main();
