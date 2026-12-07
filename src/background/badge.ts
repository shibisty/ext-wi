import { t } from '@/shared/i18n';
import { subDaysLeft, type Subscription } from '@/shared/subs';

export interface BadgeState {
  text: string;
  title: string;
  color: string;
}

export const BADGE_COLOR = '#dc2626';
export const SETUP_COLOR = '#2563eb';

/** Badge = number of domains expiring within `warnDays`; tooltip lists them soonest first. */
/** While the popup has never been opened after install, a blue NEW invites the user in (expiry alerts still win). */
export function computeBadge(subs: Subscription[], warnDays: number, now = Date.now(), setupPending = false): BadgeState {
  const hot = subs
    .map(s => ({ domain: s.domain, left: subDaysLeft(s, now) }))
    .filter((x): x is { domain: string; left: number } => x.left != null && x.left <= warnDays)
    .sort((a, b) => a.left - b.left);
  if (!hot.length) {
    return setupPending
      ? { text: 'NEW', title: t('badge.setup'), color: SETUP_COLOR }
      : { text: '', title: t('badge.title'), color: BADGE_COLOR };
  }
  const lines = hot.map(x => `${x.domain} — ${x.left < 0 ? t('badge.expired') : t('badge.days', { n: x.left })}`);
  return { text: String(hot.length), title: [t('badge.expiring'), ...lines].join('\n'), color: BADGE_COLOR };
}
