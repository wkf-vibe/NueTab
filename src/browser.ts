import type { BookmarkNode, HistoryItem } from './types';

// 统一兼容 Firefox (browser.*) 与 Chrome (chrome.*) 的轻量封装层
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;

function getExtApi() {
  return g.browser ?? g.chrome ?? null;
}

function chromeCallbackPromise<T>(invoke: (cb: (result: T) => void) => void, fallback?: T): Promise<T> {
  const api = getExtApi();
  return new Promise((resolve, reject) => {
    invoke((res: T) => {
      const err = api?.runtime?.lastError;
      if (err) {
        reject(new Error(err.message || 'Extension API error'));
        return;
      }
      resolve(res ?? (fallback as T));
    });
  });
}

export function hasExtensionStorage(): boolean {
  const api = getExtApi();
  return Boolean(api?.storage?.local);
}

export function storageGet<T extends Record<string, unknown>>(keys: string[]): Promise<Partial<T>> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve({});
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.get(keys) as Promise<Partial<T>>;
  }
  return chromeCallbackPromise<Partial<T>>((cb) => api.storage.local.get(keys, cb), {});
}

export function storageSet(items: Record<string, unknown>): Promise<void> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve();
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.set(items) as Promise<void>;
  }
  return chromeCallbackPromise<void>((cb) => api.storage.local.set(items, () => cb(undefined)));
}

export function storageRemove(keys: string | string[]): Promise<void> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve();
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.remove(keys) as Promise<void>;
  }
  return chromeCallbackPromise<void>((cb) => api.storage.local.remove(keys, () => cb(undefined)));
}

export function onStorageChanged(
  listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
): void {
  const api = getExtApi();
  if (api?.storage?.onChanged) {
    api.storage.onChanged.addListener(listener);
  }
}

export function runtimeSendMessage<T = unknown>(message: unknown): Promise<T | null> {
  const api = getExtApi();
  if (!api?.runtime?.sendMessage) return Promise.resolve(null);
  try {
    if (g.browser?.runtime?.sendMessage) {
      return (g.browser.runtime.sendMessage(message) as Promise<T>).catch(() => null);
    }
    return new Promise((resolve) => {
      api.runtime.sendMessage(message, (res: T) => {
        void api.runtime.lastError;
        resolve(res ?? null);
      });
    });
  } catch {
    return Promise.resolve(null);
  }
}

export function onRuntimeMessage(
  listener: (
    message: Record<string, unknown>,
    sender: unknown,
    sendResponse: (response?: unknown) => void
  ) => boolean | void
): void {
  const api = getExtApi();
  if (api?.runtime?.onMessage) {
    api.runtime.onMessage.addListener(listener);
  }
}

export function runtimeGetURL(path: string): string {
  const api = getExtApi();
  return api?.runtime?.getURL ? api.runtime.getURL(path) : path;
}

export function tabsQueryActive(): Promise<Array<{ id?: number; url?: string; title?: string }>> {
  const api = getExtApi();
  if (!api?.tabs?.query) return Promise.resolve([]);
  if (g.browser?.tabs?.query) {
    return g.browser.tabs.query({ active: true, currentWindow: true });
  }
  return chromeCallbackPromise<Array<{ id?: number; url?: string; title?: string }>>(
    (cb) => api.tabs.query({ active: true, currentWindow: true }, cb),
    []
  );
}

export function tabsCreate(url: string): Promise<void> {
  const api = getExtApi();
  if (!api?.tabs?.create) return Promise.resolve();
  if (g.browser?.tabs?.create) {
    return g.browser.tabs.create({ url }).then(() => undefined);
  }
  return chromeCallbackPromise<void>((cb) => api.tabs.create({ url }, () => cb(undefined)));
}

export function hasBookmarksApi(): boolean {
  const api = getExtApi();
  return Boolean(api?.bookmarks);
}

export function bookmarksGetTree(): Promise<BookmarkNode[]> {
  const api = getExtApi();
  if (!api?.bookmarks?.getTree) return Promise.resolve([]);
  if (g.browser?.bookmarks?.getTree) {
    return g.browser.bookmarks.getTree();
  }
  return chromeCallbackPromise<BookmarkNode[]>((cb) => api.bookmarks.getTree(cb), []);
}

export function bookmarksGetSubTree(id: string): Promise<BookmarkNode[]> {
  const api = getExtApi();
  if (!api?.bookmarks?.getSubTree) return Promise.resolve([]);
  if (g.browser?.bookmarks?.getSubTree) {
    return g.browser.bookmarks.getSubTree(id);
  }
  return chromeCallbackPromise<BookmarkNode[]>((cb) => api.bookmarks.getSubTree(id, cb), []);
}

export function bookmarksRemove(id: string): Promise<void> {
  const api = getExtApi();
  if (!api?.bookmarks?.remove) return Promise.resolve();
  if (g.browser?.bookmarks?.remove) {
    return g.browser.bookmarks.remove(id);
  }
  return chromeCallbackPromise<void>((cb) => api.bookmarks.remove(id, () => cb(undefined)));
}

export function hasHistoryApi(): boolean {
  const api = getExtApi();
  return Boolean(api?.history);
}

export function historySearch(maxResults = 100, text = ''): Promise<HistoryItem[]> {
  const api = getExtApi();
  if (!api?.history?.search) return Promise.resolve([]);
  if (g.browser?.history?.search) {
    return g.browser.history.search({ text, maxResults });
  }
  return chromeCallbackPromise<HistoryItem[]>((cb) => api.history.search({ text, maxResults }, cb), []);
}

export function historyDeleteUrl(url: string): Promise<void> {
  const api = getExtApi();
  if (!api?.history?.deleteUrl) return Promise.resolve();
  if (g.browser?.history?.deleteUrl) {
    return g.browser.history.deleteUrl({ url });
  }
  return chromeCallbackPromise<void>((cb) => api.history.deleteUrl({ url }, () => cb(undefined)));
}
