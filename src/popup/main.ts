import './popup.css';
import { getLang, langDir, loadLang, setLang } from '@/shared/i18n';
import { browserLanguages, getSettings, resolveLang } from '@/shared/settings';
import { applyA11y, applyMirroredA11y } from './a11y';
import { runOnboarding, runTour } from './onboarding';
import { initTabs, isTab, showTab, type Tab } from './router';
import { applyMirroredTheme, applyTheme } from './theme';
import { applyI18n } from './ui/dom';
import { initMyIp } from './views/myip';
import { initSearch } from './views/search';
import { initSettings } from './views/settings';
import { initSubs } from './views/subs';

// Paint with the last known theme and text size right away, before the async settings read.
applyMirroredTheme();
applyMirroredA11y();
document.documentElement.classList.add('no-anim');

const REOPEN_KEY = 'reopenTab';

function initialTab(): Tab {
  try {
    const t = sessionStorage.getItem(REOPEN_KEY);
    sessionStorage.removeItem(REOPEN_KEY);
    if (isTab(t)) return t;
  } catch {
    /* ignore */
  }
  return 'myip';
}

/** Changing the language rebuilds every view, so simply reload the popup on the same tab. */
function reloadOn(tab: Tab): void {
  try {
    sessionStorage.setItem(REOPEN_KEY, tab);
  } catch {
    /* ignore */
  }
  location.reload();
}

async function main(): Promise<void> {
  const settings = await getSettings();
  applyTheme(settings.theme);
  applyA11y(settings.a11y);
  const lang = resolveLang(settings.lang, browserLanguages());
  await loadLang(lang).catch(() => undefined); // missing file → English fallback
  setLang(lang);
  document.documentElement.lang = getLang();
  document.documentElement.dir = langDir(getLang());
  applyI18n();

  initTabs();
  initMyIp();
  initSearch();
  await Promise.all([
    initSubs(),
    initSettings({ onLangChange: () => reloadOn('settings'), onReplayTour: () => runTour() }),
  ]);
  showTab(initialTab());
  await runOnboarding({ onLangChange: () => reloadOn('myip') });

  requestAnimationFrame(() => document.documentElement.classList.remove('no-anim'));
}

void main();
