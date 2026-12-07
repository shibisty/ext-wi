import { errorText } from '@/shared/errors';
import { fmt, t } from '@/shared/i18n';
import { getSettings, saveSettings, SETTINGS_KEY, type Settings } from '@/shared/settings';
import {
  addSub, checkSub, effectiveExpiry, isHot, isSubKey, patchSub, removeSub, sortByExpiry, splitInterval,
  subDaysLeft, toMinutes, UNITS, getSubs, type Change, type LegacyChange, type Subscription, type Unit,
} from '@/shared/subs';
import { activeTab, onShow } from '../router';
import { $, el, kv, message } from '../ui/dom';

const DASH = '—';

export function changeText(c: Change | LegacyChange): string {
  if ('text' in c) return c.text;
  switch (c.kind) {
    case 'expires':
      return t('change.expires', { from: fmt.date(c.from) ?? DASH, to: fmt.date(c.to) ?? DASH }) + (c.renewed ? t('change.renewed') : '');
    case 'registrar':
      return t('change.registrar', { from: c.from || DASH, to: c.to || DASH });
    case 'status':
      return t('change.status', { to: c.to || DASH });
    case 'ns':
      return t('change.ns', { to: c.to || DASH });
  }
}

export function expiryText(s: Subscription, now = Date.now()): string | null {
  const exp = effectiveExpiry(s);
  const dl = subDaysLeft(s, now);
  if (!exp || dl == null) return null;
  const left = dl < 0 ? t('subs.expiredAgo', { n: -dl }) : t('subs.daysLeft', { n: dl });
  return `${fmt.date(exp)} · ${left}${s.expires ? '' : t('subs.manualSuffix')}`;
}

function unitSelect(value: Unit): HTMLSelectElement {
  const sel = el('select');
  for (const u of Object.keys(UNITS) as Unit[]) {
    const o = el('option', null, t(`unit.${u}`));
    o.value = u;
    sel.append(o);
  }
  sel.value = value;
  return sel;
}

function iconButton(text: string, title: string, onClick: (b: HTMLButtonElement) => void): HTMLButtonElement {
  const b = el('button', 'ghost');
  const icon = el('span', null, text);
  icon.setAttribute('aria-hidden', 'true');
  b.append(icon);
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', () => onClick(b));
  return b;
}

export function subCard(s: Subscription, settings: Settings, now = Date.now()): HTMLElement {
  const c = el('section', 'sub');
  c.dataset.domain = s.domain;
  const hot = isHot(s, settings.warnDays, now);

  const head = el('div', 'subhead');
  const name = el('b', hot ? 'bad' : null, (hot ? '● ' : '') + s.domain);
  const btns = el('span', 'subbtns');
  btns.append(
    iconButton('↻', `${t('subs.checkNow')}: ${s.domain}`, b => {
      b.disabled = true;
      void checkSub(s.domain);
    }),
    iconButton('✕', `${t('subs.remove')}: ${s.domain}`, () => void removeSub(s.domain)),
  );
  head.append(name, btns);
  c.append(head);

  const exp = expiryText(s, now);
  if (exp) c.append(kv(t('subs.expires'), exp, hot ? 'bad' : ''));

  if (!s.expires) {
    const di = el('input');
    di.type = 'date';
    di.value = s.manualExpires ?? '';
    di.setAttribute('aria-label', `${t('subs.manualDate')} — ${s.domain}`);
    di.addEventListener('change', () => void patchSub(s.domain, { manualExpires: di.value || null }));
    c.append(kv(t('subs.manualDate'), di));
    if (!exp) c.append(el('div', 'hint', t('subs.noExpiryHint')));
  }
  if (s.registrar) c.append(kv(t('subs.registrar'), s.registrar));
  if (s.rank !== undefined) c.append(kv(t('subs.rank'), s.rank == null ? t('pop.outOfTop') : fmt.number(s.rank)));

  const [n0, u0] = splitInterval(s.intervalMin);
  const wrap = el('span', 'ival');
  const ni = el('input', 'num');
  ni.type = 'number';
  ni.min = '1';
  ni.value = String(n0);
  ni.setAttribute('aria-label', `${t('subs.interval')} — ${s.domain}`);
  const us = unitSelect(u0);
  us.setAttribute('aria-label', `${t('subs.interval')} — ${s.domain}`);
  const save = () => void patchSub(s.domain, { intervalMin: toMinutes(ni.value, us.value as Unit) });
  ni.addEventListener('change', save);
  us.addEventListener('change', save);
  wrap.append(t('subs.every') + ' ', ni, us);
  c.append(kv(t('subs.interval'), wrap));
  c.append(kv(t('subs.checked'), s.lastCheck ? fmt.dateTime(s.lastCheck) : t('subs.neverChecked')));

  if (s.error) c.append(el('div', 'hint bad', errorText(s.error)));
  for (const ch of (s.changes ?? []).slice(0, 3)) {
    c.append(el('div', 'hint', `${fmt.date(ch.t)}: ${changeText(ch)}`));
  }
  return c;
}

const isEditing = (box: HTMLElement) => {
  const a = document.activeElement;
  return !!a && box.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'SELECT');
};

export async function renderSubsList(): Promise<void> {
  const [subs, settings] = await Promise.all([getSubs(), getSettings()]);
  const now = Date.now();
  const hotN = subs.filter(s => isHot(s, settings.warnDays, now)).length;

  const cnt = $('#subcount');
  cnt.textContent = subs.length ? `(${subs.length})${hotN ? ' ●' : ''}` : '';
  cnt.className = hotN ? 'bad' : '';

  const box = $('#subsList');
  if (isEditing(box)) return; // do not steal focus while the user is typing
  if (!subs.length) {
    box.replaceChildren(message(t('subs.empty')));
    return;
  }
  box.replaceChildren(...sortByExpiry(subs, now).map(s => subCard(s, settings, now)));
}

export function prefillSubscription(domain: string): void {
  $<HTMLInputElement>('#addDomain').value = domain;
  $<HTMLInputElement>('#addN').focus();
}

export async function initSubs(): Promise<void> {
  const addU = $<HTMLSelectElement>('#addU');
  addU.replaceWith(Object.assign(unitSelect('d'), { id: 'addU' }));

  $<HTMLFormElement>('#addForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#addErr');
    const btn = $<HTMLButtonElement>('#addForm button[type=submit]');
    err.textContent = '';
    btn.disabled = true;
    try {
      await addSub(
        $<HTMLInputElement>('#addDomain').value,
        toMinutes($<HTMLInputElement>('#addN').value, $<HTMLSelectElement>('#addU').value as Unit),
        $<HTMLInputElement>('#addDate').value,
      );
      $<HTMLInputElement>('#addDomain').value = '';
      $<HTMLInputElement>('#addDate').value = '';
      await renderSubsList();
    } catch (ex) {
      err.textContent = errorText(ex);
    } finally {
      btn.disabled = false;
    }
  });

  const warn = $<HTMLInputElement>('#warnDays');
  warn.value = String((await getSettings()).warnDays);
  warn.addEventListener('change', async () => {
    const s = await saveSettings({ warnDays: parseInt(warn.value, 10) });
    warn.value = String(s.warnDays);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (Object.keys(changes).some(k => isSubKey(k) || k === SETTINGS_KEY)) void renderSubsList();
  });

  onShow('subs', () => void renderSubsList());
  if (activeTab() !== 'subs') void renderSubsList(); // keep the tab counter up to date
}
