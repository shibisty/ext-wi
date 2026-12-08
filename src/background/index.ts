// Background (Chrome: service worker, Firefox: event page).
// Listeners are registered synchronously at top level so the browser can wake the worker for them.

import { loadLang, setLang } from '@/shared/i18n';
import {
  browserLanguages, getOnboarding, getSettings, ONBOARDING_KEY, resolveLang, setOnboarding, SETTINGS_KEY,
} from '@/shared/settings';
import { pruneCache } from '@/shared/storage';
import { checkSub, getSubs, isSubKey, SUB_PREFIX } from '@/shared/subs';
import { BADGE_ALARM, overdue, planAlarms } from './alarms';
import { computeBadge } from './badge';

async function syncAlarms(): Promise<void> {
  const [subs, existing] = await Promise.all([getSubs(), chrome.alarms.getAll()]);
  const plan = planAlarms(subs, existing);
  await Promise.all(plan.clear.map(n => chrome.alarms.clear(n)));
  for (const a of plan.create) {
    await chrome.alarms.create(a.name, { delayInMinutes: a.name === BADGE_ALARM ? 1 : a.periodInMinutes, periodInMinutes: a.periodInMinutes });
  }
}

async function updateBadge(): Promise<void> {
  const [subs, settings, onboarding] = await Promise.all([getSubs(), getSettings(), getOnboarding()]);
  const lang = resolveLang(settings.lang, browserLanguages());
  await loadLang(lang).catch(() => undefined);
  setLang(lang);
  const b = computeBadge(subs, settings.warnDays, Date.now(), onboarding === 'pending');
  await chrome.action.setBadgeBackgroundColor({ color: b.color });
  await chrome.action.setBadgeText({ text: b.text });
  await chrome.action.setTitle({ title: b.title });
}

/** Catch up on checks missed while the browser was closed. */
async function catchUp(): Promise<void> {
  for (const s of overdue(await getSubs())) await checkSub(s.domain);
}

async function boot(): Promise<void> {
  await pruneCache().catch(() => []);
  await syncAlarms();
  await updateBadge();
  await catchUp();
}

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name === BADGE_ALARM) return updateBadge();
  if (a.name.startsWith(SUB_PREFIX)) await checkSub(a.name.slice(SUB_PREFIX.length));
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  const keys = Object.keys(changes);
  if (keys.some(isSubKey)) void syncAlarms();
  if (keys.some(k => isSubKey(k) || k === SETTINGS_KEY || k === ONBOARDING_KEY)) void updateBadge();
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    // First run: the popup opens with accessibility settings, then the tour.
    await setOnboarding('pending');
    // Best effort: Chrome 127+ can open the popup itself; elsewhere the NEW badge invites a click.
    try {
      await chrome.action.openPopup?.();
    } catch {
      /* not supported or no focused window */
    }
  }
  await boot();
});
chrome.runtime.onStartup.addListener(() => void boot());
