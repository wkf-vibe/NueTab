import { onRuntimeMessage, storageGet, storageSet } from './browser';
import { PENDING_SHORTCUTS_KEY } from './storage';
import type { IncomingShortcut } from './types';

// 串行化对 pending 快捷方式队列的读写，避免并发写入竞态且不覆写完整配置
let storageOpQueue: Promise<unknown> = Promise.resolve();

function enqueueStorageOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = storageOpQueue.then(fn, fn);
  storageOpQueue = next.catch(() => undefined);
  return next;
}

onRuntimeMessage((message, _sender, sendResponse) => {
  if (message.action === 'addShortcut' && message.shortcut && typeof message.shortcut === 'object') {
    const shortcut = message.shortcut as IncomingShortcut;
    if (!shortcut.url) {
      sendResponse({ success: false, message: '无效链接' });
      return true;
    }

    void enqueueStorageOp(async () => {
      const res = await storageGet<{ nuetab_pending_shortcuts?: IncomingShortcut[] }>([PENDING_SHORTCUTS_KEY]);
      const pending = Array.isArray(res[PENDING_SHORTCUTS_KEY]) ? [...res[PENDING_SHORTCUTS_KEY]!] : [];
      if (!pending.some((s) => s && s.url === shortcut.url)) {
        pending.push(shortcut);
        await storageSet({ [PENDING_SHORTCUTS_KEY]: pending });
      }
    }).then(() => {
      // 已打开的 NueTab 扩展页通过 storage.onChanged 实时接收并合并
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'ackPendingShortcuts' && Array.isArray(message.urls)) {
    const ackSet = new Set(message.urls.filter((u): u is string => typeof u === 'string'));
    void enqueueStorageOp(async () => {
      const res = await storageGet<{ nuetab_pending_shortcuts?: IncomingShortcut[] }>([PENDING_SHORTCUTS_KEY]);
      const pending = Array.isArray(res[PENDING_SHORTCUTS_KEY]) ? res[PENDING_SHORTCUTS_KEY]! : [];
      const remaining = pending.filter((s) => s && !ackSet.has(s.url));
      if (remaining.length !== pending.length) {
        await storageSet({ [PENDING_SHORTCUTS_KEY]: remaining });
      }
    }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }

  return true;
});
