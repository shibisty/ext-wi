import { isIPv4, isIPv6, ptrName } from '../domain';
import { AppError } from '../errors';
import { getJSON } from '../net';
import { dns } from './dns';

/** Subset of the ipwho.is response. */
export interface IpInfo {
  success: boolean;
  message?: string;
  ip: string;
  type?: string;
  country?: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  flag?: { emoji?: string };
  timezone?: { id?: string };
  connection?: { asn?: number; org?: string; isp?: string; domain?: string };
}

export async function lookupIp(ip: string): Promise<IpInfo> {
  const j = await getJSON<IpInfo>('https://ipwho.is/' + encodeURIComponent(ip));
  if (!j.success) throw j.message ? new Error(j.message) : new AppError('err.ipNotFound');
  return j;
}

export interface MyIp {
  geo: IpInfo | null;
  ip4: string | null;
  ip6: string | null;
  main: string;
  ptr: string | null;
}

export async function gatherMyIp(): Promise<MyIp> {
  const [info, v4, v6] = await Promise.allSettled([
    getJSON<IpInfo>('https://ipwho.is/'),
    getJSON<{ ip: string }>('https://api.ipify.org?format=json'),
    getJSON<{ ip: string }>('https://api6.ipify.org?format=json'),
  ]);
  const geo = info.status === 'fulfilled' && info.value.success ? info.value : null;
  const val = <T>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : undefined);
  const ip4 = val(v4)?.ip ?? (geo && isIPv4(geo.ip) ? geo.ip : null);
  const ip6 = val(v6)?.ip ?? (geo && isIPv6(geo.ip) ? geo.ip : null);
  const main = geo?.ip ?? ip4 ?? ip6;
  if (!main) throw new AppError('err.noIp');
  let ptr: string | null = null;
  try {
    ptr = (await dns(ptrName(main), 'PTR'))[0]?.replace(/\.$/, '') || null;
  } catch {
    /* no PTR */
  }
  return { geo, ip4, ip6, main, ptr };
}
