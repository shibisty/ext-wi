import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs build scripts
import { createManifest } from '../../scripts/manifest.mjs';
// @ts-expect-error — plain .mjs build scripts
import { crc32, zipDir } from '../../scripts/zip.mjs';

describe('manifest', () => {
  it('Chrome uses a service worker; Firefox uses background scripts + gecko settings', () => {
    const c = createManifest('chrome', '1.2.3');
    const f = createManifest('firefox', '1.2.3');
    expect(c.version).toBe('1.2.3');
    expect(c.background).toEqual({ service_worker: 'background.js' });
    expect(c.browser_specific_settings).toBeUndefined();
    expect(f.background).toEqual({ scripts: ['background.js'] });
    expect(f.browser_specific_settings.gecko.id).toBeTruthy();
    expect(f.browser_specific_settings.gecko.data_collection_permissions.required.length).toBeGreaterThan(0);
  });

  it('every __MSG_x__ used by the manifest exists in every _locales file', () => {
    const used = [...JSON.stringify(createManifest('chrome', '1')).matchAll(/__MSG_(\w+)__/g)].map(m => m[1]!);
    for (const lang of ['en', 'ru', 'uk']) {
      const msgs = JSON.parse(readFileSync(`public/_locales/${lang}/messages.json`, 'utf8'));
      for (const k of used) expect(msgs[k]?.message, `${lang}:${k}`).toBeTruthy();
    }
  });
});

describe('zip writer', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });

  it('writes forward-slash names and data that inflates back', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'zip-'));
    await mkdir(join(dir, 'a', 'b'), { recursive: true });
    await writeFile(join(dir, 'a', 'b', 'f.txt'), 'hello hello hello');
    await writeFile(join(dir, 'root.json'), '{}');
    const out = join(dir, '..', `t-${Date.now()}.zip`);
    expect(await zipDir(dir, out)).toEqual(['a/b/f.txt', 'root.json']);

    const buf = await readFile(out);
    expect(buf.readUInt32LE(0)).toBe(0x04034b50);
    const nameLen = buf.readUInt16LE(26);
    const size = buf.readUInt32LE(18);
    expect(buf.subarray(30, 30 + nameLen).toString()).toBe('a/b/f.txt');
    expect(inflateRawSync(buf.subarray(30 + nameLen, 30 + nameLen + size)).toString()).toBe('hello hello hello');
    expect(buf.readUInt16LE(buf.length - 22 + 10)).toBe(2); // entries in the end record
  });
});
