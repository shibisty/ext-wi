// First-run screen: accessibility comes first, so the rest of onboarding is already readable.

import { t } from '@/shared/i18n';
import type { Settings } from '@/shared/settings';
import { fieldRow } from '../ui/controls';
import { el } from '../ui/dom';
import { a11yPanel, langControl, themeControl } from '../views/settings';
import { setBackgroundInert, trapFocus } from './modal';

export interface WelcomeHooks {
  /** Language changed — the popup reloads and the welcome screen comes back in the new language. */
  onLangChange: () => void;
  onContinue: () => void;
  onSkip: () => void;
}

export function showWelcome(s: Settings, hooks: WelcomeHooks): HTMLElement {
  const dlg = el('div', 'screen');
  dlg.id = 'welcome';
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-labelledby', 'welcome-title');
  dlg.setAttribute('aria-describedby', 'welcome-intro');

  const title = el('h1', null, t('onb.title'));
  title.id = 'welcome-title';
  title.tabIndex = -1;
  const intro = el('p', 'lead', t('onb.intro'));
  intro.id = 'welcome-intro';

  const a11y = el('section');
  a11y.setAttribute('aria-labelledby', 'welcome-a11y');
  const a11yTitle = el('h2', null, t('a11y.title'));
  a11yTitle.id = 'welcome-a11y';
  a11y.append(a11yTitle, a11yPanel(s.a11y));

  const look = el('section');
  look.setAttribute('aria-labelledby', 'welcome-look');
  const lookTitle = el('h2', null, t('onb.appearance'));
  lookTitle.id = 'welcome-look';
  look.append(
    lookTitle,
    fieldRow(t('settings.language'), langControl(s.lang, hooks.onLangChange)),
    fieldRow(t('settings.theme'), themeControl(s.theme)),
  );

  const skip = el('button', 'secondary', t('onb.skip'));
  skip.type = 'button';
  skip.dataset.action = 'skip';
  const go = el('button', null, t('onb.startTour'));
  go.type = 'button';
  go.dataset.action = 'continue';
  const actions = el('div', 'actions');
  actions.append(skip, go);

  dlg.append(title, intro, a11y, look, actions);
  document.body.append(dlg);
  setBackgroundInert(true);
  const releaseTrap = trapFocus(dlg);

  const close = (then: () => void) => {
    releaseTrap();
    dlg.remove();
    setBackgroundInert(false);
    then();
  };
  skip.addEventListener('click', () => close(hooks.onSkip));
  go.addEventListener('click', () => close(hooks.onContinue));
  dlg.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(hooks.onSkip);
    }
  });

  title.focus();
  return dlg;
}
