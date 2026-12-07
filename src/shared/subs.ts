import { medianRank, trancoRanks } from './api/tranco';
import { parseRdap, rdapDomain, type DomainSnapshot } from './api/rdap';
import { isValidDomain, normalizeDomain } from './domain';
import { AppError, toStoredError, type StoredError } from './errors';
import { daysLeft } from './stats';
import { getAll, getItem, removeItem, setItem } from './storage';

export const SUB_PREFIX = 'sub:';
/** Minimum check interval, minutes. */
export const MIN_INTERVAL = 5;
export const MAX_CHANGES = 10;
export const RANK_TTL = 12 * 3600e3;

/** Structured change record — rendered in the current UI language. */
export type ChangeKind = 'expires' | 'registrar' | 'status' | 'ns';
export interface Change {
  t: number;
  kind: ChangeKind;
  from?: string | null;
  to?: string | null;
  renewed?: boolean;
}
/** v1 stored pre-rendered Russian text; still displayed as is. */
export interface LegacyChange {
  t: number;
  text: string;
}

export interface Subscription {
  domain: string;
  intervalMin: number;
  manualExpires: string | null;
  addedAt: number;
  lastCheck: number;
  snap?: DomainSnapshot;
  expires?: string | null;
  registrar?: string | null;
  /** undefined = never fetched, null = outside the top 1M. */
  rank?: number | null;
  rankAt?: number;
  /** v1 stored a plain string. */
  error?: StoredError | string | null;
  changes?: Array<Change | LegacyChange>;
}

export const subKey = (domain: string) => SUB_PREFIX + domain;
export const isSubKey = (key: string) => key.startsWith(SUB_PREFIX);

// ---------- intervals ----------

export const UNITS = { min: 1, h: 60, d: 1440 } as const;
export type Unit = keyof typeof UNITS;

export function toMinutes(n: number | string, unit: Unit): number {
  return Math.max(MIN_INTERVAL, Math.round(Number(n) * UNITS[unit]) || MIN_INTERVAL);
}

export function splitInterval(min: number): [number, Unit] {
  if (min % 1440 === 0) return [min / 1440, 'd'];
  if (min % 60 === 0) return [min / 60, 'h'];
  return [min, 'min'];
}

// ---------- expiry ----------

export const effectiveExpiry = (s: Pick<Subscription, 'expires' | 'manualExpires'>): string | null =>
  s.expires || s.manualExpires || null;

export function subDaysLeft(s: Subscription, now = Date.now()): number | null {
  const exp = effectiveExpiry(s);
  return exp ? daysLeft(exp, now) : null;
}

export const isHot = (s: Subscription, warnDays: number, now = Date.now()): boolean => {
  const d = subDaysLeft(s, now);
  return d != null && d <= warnDays;
};

/** Soonest expiry first; subscriptions without a date go last. */
export function sortByExpiry(subs: Subscription[], now = Date.now()): Subscription[] {
  const key = (s: Subscription) => subDaysLeft(s, now) ?? Infinity;
  return [...subs].sort((a, b) => key(a) - key(b));
}

// ---------- diff ----------

const ts = (d: string | null | undefined) => (d ? new Date(d).getTime() : null);
const listEq = (a: readonly string[] = [], b: readonly string[] = []) => a.join() === b.join();

export function diffSnap(a: DomainSnapshot, b: DomainSnapshot, t = Date.now()): Change[] {
  const out: Change[] = [];
  const ta = ts(a.expires);
  const tb = ts(b.expires);
  if (ta !== tb) {
    out.push({ t, kind: 'expires', from: a.expires, to: b.expires, renewed: ta != null && tb != null && tb > ta });
  }
  if ((a.registrar || '') !== (b.registrar || '')) out.push({ t, kind: 'registrar', from: a.registrar, to: b.registrar });
  if (!listEq(a.status, b.status)) out.push({ t, kind: 'status', to: (b.status ?? []).join(', ') || null });
  if (!listEq(a.ns, b.ns)) out.push({ t, kind: 'ns', to: (b.ns ?? []).join(', ') || null });
  return out;
}

// ---------- storage ----------

export async function getSubs(): Promise<Subscription[]> {
  const all = await getAll();
  return Object.entries(all)
    .filter(([k]) => isSubKey(k))
    .map(([, v]) => v as Subscription);
}

export const getSub = (domain: string) => getItem<Subscription>(subKey(domain));

export async function patchSub(domain: string, patch: Partial<Subscription>): Promise<void> {
  const cur = await getSub(domain);
  if (cur) await setItem(subKey(domain), { ...cur, ...patch });
}

export const removeSub = (domain: string) => removeItem(subKey(domain));

export async function addSub(raw: string, intervalMin: number, manualExpires?: string | null): Promise<string> {
  let domain = normalizeDomain(raw);
  if (!isValidDomain(domain)) throw new AppError('err.badDomain');
  try {
    domain = (await rdapDomain(domain)).domain;
  } catch {
    /* zone without RDAP — keep what the user typed */
  }
  if (await getSub(domain)) throw new AppError('err.duplicate');
  const sub: Subscription = {
    domain,
    intervalMin: Math.max(MIN_INTERVAL, intervalMin),
    manualExpires: manualExpires || null,
    addedAt: Date.now(),
    lastCheck: 0,
  };
  await setItem(subKey(domain), sub);
  await checkSub(domain);
  return domain;
}

/** Refreshes RDAP data (and the Tranco rank at most every 12 h). Keeps old data on failure. */
export async function checkSub(domain: string): Promise<void> {
  const cur = await getSub(domain);
  if (!cur) return;
  const now = Date.now();
  const upd: Partial<Subscription> = { lastCheck: now };
  try {
    const { data } = await rdapDomain(domain);
    const snap = parseRdap(data);
    if (cur.snap) {
      const d = diffSnap(cur.snap, snap, now);
      if (d.length) upd.changes = [...d, ...(cur.changes ?? [])].slice(0, MAX_CHANGES);
    }
    Object.assign(upd, { snap, expires: snap.expires, registrar: snap.registrar, error: null });
  } catch (e) {
    upd.error = toStoredError(e);
  }
  if (!cur.rankAt || now - cur.rankAt > RANK_TTL) {
    try {
      upd.rank = medianRank(await trancoRanks(domain));
      upd.rankAt = now;
    } catch {
      /* try next time */
    }
  }
  // The subscription may have been removed or edited while the requests were running.
  const fresh = await getSub(domain);
  if (!fresh) return;
  await setItem(subKey(domain), { ...fresh, ...upd });
}
