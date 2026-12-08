import { LANG_NAMES, LANGS, langDir, t, type MsgKey } from '@/shared/i18n';
import {
  getSettings, saveA11y, saveSettings, THEMES, type A11ySettings, type LangPref, type Settings, type ThemePref,
} from '@/shared/settings';
import { applyA11y } from '../a11y';
import { applyTheme } from '../theme';
import { a11yControls, fieldRow, segmented } from '../ui/controls';
import { $, el } from '../ui/dom';

const THEME_LABELS: Record<ThemePref, MsgKey> = {
  auto: 'settings.themeAuto',
  light: 'settings.themeLight',
  dark: 'settings.themeDark',
};

export function themeControl(current: ThemePref): HTMLElement {
  return segmented(
    t('settings.theme'),
    THEMES.map(v => ({ value: v, label: t(THEME_LABELS[v]) })),
    current,
    async theme => {
      applyTheme(theme);
      await saveSettings({ theme });
    },
  );
}

export function langControl(current: LangPref, onChange: (lang: LangPref) => void): HTMLSelectElement {
  const sel = el('select');
  const auto = el('option', null, t('settings.langAuto'));
  auto.value = 'auto';
  sel.append(
    auto,
    ...[...LANGS].sort((a, b) => LANG_NAMES[a].localeCompare(LANG_NAMES[b], 'en')).map(l => {
      const o = el('option', null, LANG_NAMES[l]);
      o.value = l;
      o.lang = l;
      o.dir = langDir(l);
      return o;
    }),
  );
  sel.value = current;
  sel.addEventListener('change', async () => {
    const lang = sel.value as LangPref;
    await saveSettings({ lang });
    onChange(lang);
  });
  return sel;
}

/** Applies at once, then persists — the user sees the effect while still on the control. */
export function a11yPanel(current: A11ySettings): HTMLElement {
  let state = current;
  return a11yControls(current, async patch => {
    state = { ...state, ...patch };
    applyA11y(state);
    await saveA11y(patch);
  });
}

export interface SettingsHooks {
  onLangChange: () => void;
  onReplayTour: () => void;
}

export function renderSettings(s: Settings, hooks: SettingsHooks): void {
  $('#appearance').replaceChildren(
    fieldRow(t('settings.theme'), themeControl(s.theme)),
    fieldRow(t('settings.language'), langControl(s.lang, hooks.onLangChange)),
  );
  $('#a11ySettings').replaceChildren(a11yPanel(s.a11y));

  const replay = el('button', 'secondary', t('settings.replayTour'));
  replay.type = 'button';
  replay.id = 'replayTour';
  replay.addEventListener('click', hooks.onReplayTour);
  const { version } = chrome.runtime.getManifest();
  $('#about').replaceChildren(el('p', 'hint', `${t('badge.title')} · ${t('settings.version', { v: version })}`), replay);
}

export async function initSettings(hooks: SettingsHooks): Promise<void> {
  renderSettings(await getSettings(), hooks);
}
