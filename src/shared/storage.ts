// Thin typed wrapper over chrome.storage.local (promise API works in Chrome and Firefox MV3).

const area = () => chrome.storage.local;

export async function getItem<T>(key: string): Promise<T | undefined> {
  const r = await area().get(key);
  return r[key] as T | undefined;
}

export async function setItem<T>(key: string, value: T): Promise<void> {
  await area().set({ [key]: value });
}

export async function removeItem(key: string | string[]): Promise<void> {
  await area().remove(key);
}

export async function getAll(): Promise<Record<string, unknown>> {
  return area().get(null);
}

// ---------- TTL cache ----------

export const CACHE_PREFIX = 'cache:';
export const DEFAULT_TTL = 12 * 3600e3;

interface CacheEntry<T> {
  t: number;
  v: T;
}

/** Returns a fresh cached value or calls `fn` and stores its result. Storage failures never break the call. */
export async function cached<T>(key: string, fn: () => Promise<T>, ttl = DEFAULT_TTL): Promise<T> {
  const k = CACHE_PREFIX + key;
  try {
    const hit = await getItem<CacheEntry<T>>(k);
    if (hit && Date.now() - hit.t < ttl) return hit.v;
  } catch {
    /* ignore */
  }
  const v = await fn();
  try {
    await setItem<CacheEntry<T>>(k, { t: Date.now(), v });
  } catch {
    /* ignore */
  }
  return v;
}

export const dropCache = (key: string) => removeItem(CACHE_PREFIX + key);

/** Legacy (v1) cache keys, which stored data in another shape. */
const LEGACY_KEYS = (k: string) => k === 'myip' || k.startsWith('tranco:');

/** Removes stale cache entries and v1 leftovers so storage does not grow forever. */
export async function pruneCache(maxAge = DEFAULT_TTL, now = Date.now()): Promise<string[]> {
  const all = await getAll();
  const stale = Object.entries(all)
    .filter(([k, v]) => LEGACY_KEYS(k) || (k.startsWith(CACHE_PREFIX) && now - ((v as CacheEntry<unknown>)?.t ?? 0) > maxAge))
    .map(([k]) => k);
  if (stale.length) await removeItem(stale);
  return stale;
}
