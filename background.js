// background.js - Service Worker

// 串行化对 pending 快捷方式队列的读写，避免并发写入竞态且不覆写完整配置
let storageOpQueue = Promise.resolve();
function enqueueStorageOp(fn) {
  const next = storageOpQueue.then(fn, fn);
  storageOpQueue = next.catch(() => {});
  return next;
}

// 监听来自 popup / 新标签页的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'addShortcut' && message.shortcut && message.shortcut.url) {
    enqueueStorageOp(() => new Promise((resolve) => {
      chrome.storage.local.get(['nuetab_pending_shortcuts'], (result) => {
        const pending = Array.isArray(result.nuetab_pending_shortcuts) ? result.nuetab_pending_shortcuts : [];
        if (!pending.some(s => s && s.url === message.shortcut.url)) {
          pending.push(message.shortcut);
          chrome.storage.local.set({ nuetab_pending_shortcuts: pending }, resolve);
        } else {
          resolve();
        }
      });
    })).then(() => {
      // 广播给所有已打开的 NueTab 标签页，由页面合并进完整数据后确认消费
      chrome.tabs.query({ url: chrome.runtime.getURL('nuetab.html') }, (tabs) => {
        tabs.forEach(tab => {
          const p = chrome.tabs.sendMessage(tab.id, {
            action: 'addShortcut',
            shortcut: message.shortcut,
            location: message.location
          });
          if (p && p.catch) p.catch(() => {});
        });
      });
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'ackPendingShortcuts' && Array.isArray(message.urls)) {
    const ackSet = new Set(message.urls);
    enqueueStorageOp(() => new Promise((resolve) => {
      chrome.storage.local.get(['nuetab_pending_shortcuts'], (result) => {
        const pending = Array.isArray(result.nuetab_pending_shortcuts) ? result.nuetab_pending_shortcuts : [];
        const remaining = pending.filter(s => s && !ackSet.has(s.url));
        if (remaining.length !== pending.length) {
          chrome.storage.local.set({ nuetab_pending_shortcuts: remaining }, resolve);
        } else {
          resolve();
        }
      });
    })).then(() => sendResponse({ success: true }));
    return true;
  }

  return true;
});
