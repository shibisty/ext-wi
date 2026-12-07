import {
  a11yFromSystem, DEFAULT_A11Y, getOnboarding, getSettings, saveSettings, setOnboarding, type Settings,
} from '@/shared/settings';
import { applyA11y } from '../a11y';
import { startTour, type TourHandle } from './tour';
import { showWelcome } from './welcome';

const sameAsDefault = (s: Settings) => JSON.stringify(s.a11y) === JSON.stringify(DEFAULT_A11Y);
const systemMatch = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;

export function runTour(): TourHandle {
  return startTour({ onEnd: () => void setOnboarding('done') });
}

/**
 * First run: accessibility/welcome screen → tour. Resumes where the user left off
 * if the popup was closed in between. Returns true when something was shown.
 */
export async function runOnboarding(hooks: { onLangChange: () => void }): Promise<boolean> {
  const state = await getOnboarding();
  if (state === 'done') return false;

  if (state === 'tour') {
    runTour();
    return true;
  }

  let settings = await getSettings();
  if (state === 'pending') {
    // Very first open: pre-select what the OS already asks for (contrast, reduced motion).
    if (sameAsDefault(settings)) {
      settings = await saveSettings({ a11y: a11yFromSystem(systemMatch) });
      applyA11y(settings.a11y);
    }
    await setOnboarding('welcome');
  }

  showWelcome(settings, {
    onLangChange: hooks.onLangChange,
    onSkip: () => void setOnboarding('done'),
    onContinue: () => {
      void setOnboarding('tour');
      runTour();
    },
  });
  return true;
}
