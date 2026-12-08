// Builds dist/chrome and dist/firefox.
//   node scripts/build.mjs                    both targets
//   node scripts/build.mjs --target=firefox   one target
//   node scripts/build.mjs --watch            rebuild on change (dev)
//   node scripts/build.mjs --zip              also write dist/<name>-<version>-<target>.zip
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { writeLocales } from './locales.mjs';
import { createManifest } from './manifest.mjs';
import { zipDir } from './zip.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => resolve(root, ...p);

const args = process.argv.slice(2);
const watch = args.includes('--watch');
const zip = args.includes('--zip');
const only = args.find(a => a.startsWith('--target='))?.split('=')[1];
const targets = only ? [only] : watch ? ['chrome'] : ['chrome', 'firefox'];
for (const tg of targets) {
  if (!['chrome', 'firefox'].includes(tg)) throw new Error(`Unknown target: ${tg}`);
}

const pkg = JSON.parse(await readFile(r('package.json'), 'utf8'));

const shared = {
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': r('src') } },
};

/** Files every build must contain — catches silently incomplete output. */
const REQUIRED = ['manifest.json', 'popup.html', 'background.js', 'icons/16.png', 'icons/48.png', 'icons/128.png', '_locales/en/messages.json'];

async function buildTarget(target, { watchMode = false } = {}) {
  const outDir = r('dist', target);
  const common = { target: 'es2022', minify: false, sourcemap: watchMode ? 'inline' : false, watch: watchMode ? {} : null };

  // Popup: an HTML entry; Vite bundles its TS/CSS and copies public/ (icons, _locales).
  await build({
    ...shared,
    root: r('src/popup'),
    base: './',
    publicDir: r('public'),
    build: {
      ...common,
      outDir,
      emptyOutDir: !watchMode,
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: r('src/popup/popup.html'),
        // Stable names: easier to diff builds and to review on AMO.
        output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' },
      },
    },
  });

  // Background: one self-contained classic script — works as a Chrome service worker
  // and as a Firefox background script without module support.
  await build({
    ...shared,
    publicDir: false,
    build: {
      ...common,
      outDir,
      emptyOutDir: false,
      lib: { entry: r('src/background/index.ts'), formats: ['iife'], name: 'WhoisBackground', fileName: () => 'background.js' },
    },
  });

  if (watchMode) return; // watchers keep running; the initial build already wrote the manifest

  await mkdir(outDir, { recursive: true });
  await writeLocales(outDir);
  await writeFile(join(outDir, 'manifest.json'), JSON.stringify(createManifest(target, pkg.version), null, 2) + '\n');

  const missing = [];
  for (const f of REQUIRED) await access(join(outDir, f)).catch(() => missing.push(f));
  if (missing.length) throw new Error(`[${target}] build is incomplete, missing: ${missing.join(', ')}`);

  if (zip) {
    const file = r('dist', `whois-lookup-${pkg.version}-${target}.zip`);
    const entries = await zipDir(outDir, file);
    console.log(`  ${target}: ${entries.length} files → ${file}`);
  }
  console.log(`✓ ${target} → dist/${target}`);
}

for (const target of targets) await buildTarget(target);
if (watch) {
  // Watch one target (Chrome unless --target is given): a full build first, then incremental rebuilds.
  await buildTarget(targets[0], { watchMode: true });
  console.log(`Watching for changes → dist/${targets[0]} (reload the extension after edits)`);
}
