import { onRuntimeMessage, storageGet, storageSet } from './browser';
import { isSafeHttpUrl } from './sanitize';
import { PENDING_SHORTCUTS_KEY } from './storage';
import type { IncomingShortcut } from './types';

// 与扩展页共享 Web Locks（不可用时降级为进程内 Promise 队列），避免与 reset/sync 竞态
let fallbackQueue: Promise<unknown> = Promise.resolve();

function withSharedStorageLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('nuetab_storage_lock', () => fn()) as Promise<T>;
  }
  const next = fallbackQueue.then(fn, fn);
  fallbackQueue = next.catch(() => undefined);
  return next;
}

onRuntimeMessage((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.action === 'addShortcut' && message.shortcut && typeof message.shortcut === 'object') {
    const shortcut = message.shortcut as IncomingShortcut;
    if (!isSafeHttpUrl(shortcut.url)) {
      sendResponse({ success: false, message: '不支持的链接协议' });
      return false;
    }

    withSharedStorageLock(async () => {
      const res = await storageGet<{ nuetab_pending_shortcuts?: IncomingShortcut[] }>([PENDING_SHORTCUTS_KEY]);
      const pending = Array.isArray(res[PENDING_SHORTCUTS_KEY]) ? [...res[PENDING_SHORTCUTS_KEY]!] : [];
      if (!pending.some((s) => s && s.url === shortcut.url)) {
        pending.push(shortcut);
        await storageSet({ [PENDING_SHORTCUTS_KEY]: pending });
      }
    })
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, message: String(err) }));
    return true;
  }

  if (message.action === 'ackPendingShortcuts' && Array.isArray(message.urls)) {
    const ackSet = new Set(message.urls.filter((u): u is string => typeof u === 'string'));
    withSharedStorageLock(async () => {
      const res = await storageGet<{ nuetab_pending_shortcuts?: IncomingShortcut[] }>([PENDING_SHORTCUTS_KEY]);
      const pending = Array.isArray(res[PENDING_SHORTCUTS_KEY]) ? res[PENDING_SHORTCUTS_KEY]! : [];
      const remaining = pending.filter((s) => s && !ackSet.has(s.url));
      if (remaining.length !== pending.length) {
        await storageSet({ [PENDING_SHORTCUTS_KEY]: remaining });
      }
    })
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, message: String(err) }));
    return true;
  }

  return false;
});
