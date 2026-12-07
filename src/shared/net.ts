import { AppError } from './errors';

export const REQUEST_TIMEOUT_MS = 15_000;

/** GET + JSON with a timeout. HTTP and network failures become translatable AppErrors. */
export async function getJSON<T = unknown>(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      headers: { Accept: 'application/rdap+json, application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    throw new AppError(name === 'TimeoutError' || name === 'AbortError' ? 'err.timeout' : 'err.network');
  }
  if (!r.ok) throw new AppError('err.http', { status: r.status });
  return (await r.json()) as T;
}
