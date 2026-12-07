// In-memory stand-in for the parts of the WebExtension API the extension uses.

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

export interface ChromeMock {
  store: Map<string, unknown>;
  alarms: Map<string, { name: string; periodInMinutes?: number; scheduledTime: number }>;
  badge: { text: string; color: string; title: string };
  activeTabUrl: string | undefined;
  api: typeof chrome;
}

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

export function createChromeMock(): ChromeMock {
  const store = new Map<string, unknown>();
  const listeners = new Set<Listener>();
  const alarms: ChromeMock['alarms'] = new Map();
  const badge = { text: '', color: '', title: '' };
  const mock = { store, alarms, badge, activeTabUrl: undefined } as ChromeMock;

  const emit = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (Object.keys(changes).length) for (const l of listeners) l(changes, 'local');
  };

  const local = {
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      const out: Record<string, unknown> = {};
      if (keys == null) {
        for (const [k, v] of store) out[k] = clone(v);
      } else {
        const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
        for (const k of list) if (store.has(k)) out[k] = clone(store.get(k));
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: clone(store.get(k)), newValue: clone(v) };
        store.set(k, clone(v));
      }
      emit(changes);
    },
    async remove(keys: string | string[]) {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const k of typeof keys === 'string' ? [keys] : keys) {
        if (store.has(k)) changes[k] = { oldValue: clone(store.get(k)) };
        store.delete(k);
      }
      emit(changes);
    },
    async clear() {
      store.clear();
    },
  };

  mock.api = {
    storage: {
      local,
      onChanged: {
        addListener: (l: Listener) => listeners.add(l),
        removeListener: (l: Listener) => listeners.delete(l),
      },
    },
    alarms: {
      async getAll() {
        return [...alarms.values()].map(a => ({ ...a }));
      },
      async create(name: string, info: { delayInMinutes?: number; periodInMinutes?: number }) {
        alarms.set(name, { name, periodInMinutes: info.periodInMinutes, scheduledTime: Date.now() + (info.delayInMinutes ?? 0) * 60e3 });
      },
      async clear(name: string) {
        return alarms.delete(name);
      },
      onAlarm: { addListener() {} },
    },
    action: {
      async setBadgeText({ text }: { text: string }) {
        badge.text = text;
      },
      async setBadgeBackgroundColor({ color }: { color: string }) {
        badge.color = color;
      },
      async setTitle({ title }: { title: string }) {
        badge.title = title;
      },
    },
    runtime: {
      getManifest: () => ({ name: 'WHOIS Lookup', version: '2.0.0', manifest_version: 3 }),
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
    },
    tabs: {
      async query() {
        return mock.activeTabUrl ? [{ url: mock.activeTabUrl }] : [];
      },
    },
    i18n: { getUILanguage: () => 'en-US' },
  } as unknown as typeof chrome;

  return mock;
}
