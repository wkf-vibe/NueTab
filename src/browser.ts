import type { BookmarkNode, HistoryItem } from './types';

// 统一兼容 Firefox (browser.*) 与 Chrome (chrome.*) 的轻量封装层
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;

function getExtApi() {
  return g.browser ?? g.chrome ?? null;
}

export function hasExtensionStorage(): boolean {
  const api = getExtApi();
  return Boolean(api?.storage?.local);
}

export function storageGet<T extends Record<string, unknown>>(keys: string[]): Promise<Partial<T>> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve({});
  // Firefox browser.storage.local.get 返回 Promise；Chrome MV3 也支持 Promise，但兼容回调写法更稳妥
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.get(keys) as Promise<Partial<T>>;
  }
  return new Promise((resolve) => {
    api.storage.local.get(keys, (res: Partial<T>) => resolve(res || {}));
  });
}

export function storageSet(items: Record<string, unknown>): Promise<void> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve();
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.set(items) as Promise<void>;
  }
  return new Promise((resolve) => {
    api.storage.local.set(items, () => resolve());
  });
}

export function storageRemove(keys: string | string[]): Promise<void> {
  const api = getExtApi();
  if (!api?.storage?.local) return Promise.resolve();
  if (g.browser?.storage?.local) {
    return g.browser.storage.local.remove(keys) as Promise<void>;
  }
  return new Promise((resolve) => {
    api.storage.local.remove(keys, () => resolve());
  });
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
        // 消费 chrome.runtime.lastError 避免控制台未捕获报错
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
  return new Promise((resolve) => {
    api.tabs.query({ active: true, currentWindow: true }, (tabs: Array<{ id?: number; url?: string; title?: string }>) =>
      resolve(tabs || [])
    );
  });
}

export function tabsCreate(url: string): Promise<void> {
  const api = getExtApi();
  if (!api?.tabs?.create) return Promise.resolve();
  if (g.browser?.tabs?.create) {
    return g.browser.tabs.create({ url }).then(() => undefined);
  }
  return new Promise((resolve) => {
    api.tabs.create({ url }, () => resolve());
  });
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
  return new Promise((resolve) => {
    api.bookmarks.getTree((nodes: BookmarkNode[]) => resolve(nodes || []));
  });
}

export function bookmarksGetSubTree(id: string): Promise<BookmarkNode[]> {
  const api = getExtApi();
  if (!api?.bookmarks?.getSubTree) return Promise.resolve([]);
  if (g.browser?.bookmarks?.getSubTree) {
    return g.browser.bookmarks.getSubTree(id);
  }
  return new Promise((resolve) => {
    api.bookmarks.getSubTree(id, (nodes: BookmarkNode[]) => resolve(nodes || []));
  });
}

export function bookmarksRemove(id: string): Promise<void> {
  const api = getExtApi();
  if (!api?.bookmarks?.remove) return Promise.resolve();
  if (g.browser?.bookmarks?.remove) {
    return g.browser.bookmarks.remove(id);
  }
  return new Promise((resolve) => {
    api.bookmarks.remove(id, () => resolve());
  });
}

export function hasHistoryApi(): boolean {
  const api = getExtApi();
  return Boolean(api?.history);
}

export function historySearch(maxResults = 100): Promise<HistoryItem[]> {
  const api = getExtApi();
  if (!api?.history?.search) return Promise.resolve([]);
  if (g.browser?.history?.search) {
    return g.browser.history.search({ text: '', maxResults });
  }
  return new Promise((resolve) => {
    api.history.search({ text: '', maxResults }, (items: HistoryItem[]) => resolve(items || []));
  });
}

export function historyDeleteUrl(url: string): Promise<void> {
  const api = getExtApi();
  if (!api?.history?.deleteUrl) return Promise.resolve();
  if (g.browser?.history?.deleteUrl) {
    return g.browser.history.deleteUrl({ url });
  }
  return new Promise((resolve) => {
    api.history.deleteUrl({ url }, () => resolve());
  });
}
