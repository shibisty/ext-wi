import { afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { preloadAll, setLang } from '@/shared/i18n';
import { createChromeMock, type ChromeMock } from './helpers/chrome-mock';

declare global {
  // eslint-disable-next-line no-var
  var chromeMock: ChromeMock;
}

beforeAll(() => preloadAll());

beforeEach(() => {
  const mock = createChromeMock();
  globalThis.chromeMock = mock;
  vi.stubGlobal('chrome', mock.api);
  setLang('en');
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
