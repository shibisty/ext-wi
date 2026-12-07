import { SUB_PREFIX, type Subscription } from '@/shared/subs';

export const BADGE_ALARM = 'badge';
export const BADGE_PERIOD_MIN = 60;

export interface AlarmPlan {
  clear: string[];
  create: Array<{ name: string; periodInMinutes: number }>;
}

/** Diff between the alarms that exist and the ones the subscriptions need. Pure, so it is testable. */
export function planAlarms(
  subs: Pick<Subscription, 'domain' | 'intervalMin'>[],
  existing: Pick<chrome.alarms.Alarm, 'name' | 'periodInMinutes'>[],
): AlarmPlan {
  const want = new Map(subs.map(s => [SUB_PREFIX + s.domain, s.intervalMin]));
  const clear = existing.filter(a => a.name.startsWith(SUB_PREFIX) && !want.has(a.name)).map(a => a.name);
  const create: AlarmPlan['create'] = [];
  for (const [name, min] of want) {
    const ex = existing.find(a => a.name === name);
    if (!ex || ex.periodInMinutes !== min) create.push({ name, periodInMinutes: min });
  }
  if (!existing.some(a => a.name === BADGE_ALARM)) create.push({ name: BADGE_ALARM, periodInMinutes: BADGE_PERIOD_MIN });
  return { clear, create };
}

/** Subscriptions whose scheduled check was missed (e.g. the browser was closed). */
export function overdue<T extends Pick<Subscription, 'lastCheck' | 'intervalMin'>>(subs: T[], now = Date.now()): T[] {
  return subs.filter(s => now - (s.lastCheck || 0) > s.intervalMin * 60e3);
}
