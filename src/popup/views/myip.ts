import { gatherMyIp } from '@/shared/api/ip';
import { t } from '@/shared/i18n';
import { cached, dropCache } from '@/shared/storage';
import { onShow } from '../router';
import { $, errBlock, message } from '../ui/dom';
import { myIpSections, readBrowserEnv } from '../ui/sections';

const CACHE_KEY = 'myip';
const TTL = 2 * 60e3;
let busy = false;

export async function loadMyIp(force = false): Promise<void> {
  if (busy) return;
  busy = true;
  const box = $('#myip');
  box.setAttribute('aria-busy', 'true');
  if (!box.childElementCount || force) box.replaceChildren(message(t('myip.detecting')));
  try {
    if (force) await dropCache(CACHE_KEY).catch(() => undefined);
    const d = await cached(CACHE_KEY, gatherMyIp, TTL);
    box.replaceChildren(...myIpSections(d, readBrowserEnv()));
  } catch (e) {
    box.replaceChildren(errBlock(t('tab.myip'), e));
  } finally {
    box.removeAttribute('aria-busy');
    busy = false;
  }
}

export function initMyIp(): void {
  $('#myipRefresh').addEventListener('click', () => void loadMyIp(true));
  onShow('myip', () => void loadMyIp());
}
