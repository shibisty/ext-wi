import { hasKey, t, type MsgKey, type Params } from './i18n';

/** An error whose user-facing text is a translation key, so it is rendered in the current UI language. */
export class AppError extends Error {
  constructor(
    readonly key: MsgKey,
    readonly params?: Params,
  ) {
    super(key);
    this.name = 'AppError';
  }
}

/** Serializable form of an error, safe to keep in chrome.storage. */
export interface StoredError {
  key?: MsgKey;
  params?: Params;
  message?: string;
}

export function toStoredError(e: unknown): StoredError {
  if (e instanceof AppError) return e.params ? { key: e.key, params: e.params } : { key: e.key };
  return { message: e instanceof Error ? e.message : String(e) };
}

/** Text for an error object, a stored error, or a legacy plain-string error. */
export function errorText(e: unknown): string {
  if (e instanceof AppError) return t(e.key, e.params);
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object') {
    const s = e as StoredError;
    if (s.key && hasKey(s.key)) return t(s.key, s.params);
    if (typeof s.message === 'string') return s.message;
  }
  return String(e);
}
