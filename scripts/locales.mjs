// Generates _locales/<code>/messages.json (store listing + browser UI) from the same
// locale files the popup uses, so there is one place to translate.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCALES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/shared/i18n/locales');
/** Chrome rejects longer manifest descriptions. */
export const MAX_DESCRIPTION = 132;
export const EXT_NAME = 'WHOIS Lookup';

/** Reads a locale file, resolving "@extends" (en_GB → en). */
export async function readLocale(name, dir = LOCALES_DIR) {
  const own = JSON.parse(await readFile(join(dir, `${name}.json`), 'utf8'));
  const base = own['@extends'];
  return base ? { ...(await readLocale(base.replace('-', '_'), dir)), ...own } : own;
}

/** Folder names to generate: every locale file plus en_US (an alias of en). */
export async function localeNames(dir = LOCALES_DIR) {
  const names = (await readdir(dir)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
  return [...names, 'en_US'].sort();
}

export async function messagesFor(name, dir = LOCALES_DIR) {
  const dict = await readLocale(name === 'en_US' ? 'en' : name, dir);
  const description = dict['meta.description'];
  if (!description) throw new Error(`${name}: meta.description is missing`);
  if ([...description].length > MAX_DESCRIPTION) {
    throw new Error(`${name}: meta.description is longer than ${MAX_DESCRIPTION} characters`);
  }
  return {
    extName: { message: EXT_NAME },
    extDescription: { message: description },
    actionTitle: { message: EXT_NAME },
  };
}

export async function writeLocales(outDir, dir = LOCALES_DIR) {
  const names = await localeNames(dir);
  for (const name of names) {
    await mkdir(join(outDir, '_locales', name), { recursive: true });
    await writeFile(join(outDir, '_locales', name, 'messages.json'), JSON.stringify(await messagesFor(name, dir), null, 2) + '\n');
  }
  return names;
}
