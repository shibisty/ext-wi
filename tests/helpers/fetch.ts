import { vi } from 'vitest';

export type Route = [match: string | RegExp, respond: unknown | ((url: string) => unknown)];

/** A JSON reply with a status other than 200. */
export class Reply {
  constructor(
    readonly status: number,
    readonly body: unknown = {},
  ) {}
}

/**
 * Replaces global fetch. The first route whose pattern matches the URL answers;
 * unmatched URLs get 404. Returns the spy so tests can inspect calls.
 */
export function mockFetch(routes: Route[]) {
  const spy = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const route = routes.find(([m]) => (typeof m === 'string' ? url.includes(m) : m.test(url)));
    let body = route ? (typeof route[1] === 'function' ? (route[1] as (u: string) => unknown)(url) : route[1]) : new Reply(404);
    if (body instanceof Error) throw body;
    let status = 200;
    if (body instanceof Reply) {
      status = body.status;
      body = body.body;
    }
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

export const urls = (spy: ReturnType<typeof mockFetch>) => spy.mock.calls.map(c => String(c[0]));
