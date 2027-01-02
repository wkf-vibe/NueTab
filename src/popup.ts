import { runtimeGetURL, runtimeSendMessage, tabsCreate, tabsQueryActive } from './browser';
import { uid } from './sanitize';
import type { IncomingShortcut, ShortcutLoc } from './types';

function isRestrictedUrl(url: string): boolean {
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('moz-extension://') ||
    url.startsWith('about:') ||
    url.startsWith('edge://')
  );
}

document.addEventListener('DOMContentLoaded', () => {
  const statusEl = document.getElementById('status');

  const showStatus = (msg: string, type: 'success' | 'error') => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = `status ${type}`;
    setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'status';
    }, 2000);
  };

  const addShortcut = async (tab: { url?: string; title?: string }, location: ShortcutLoc) => {
    const url = tab.url || '';
    const title = tab.title || 'Untitled';
    if (!url || isRestrictedUrl(url)) {
      showStatus('无法添加此页面', 'error');
      return;
    }

    const newItem: IncomingShortcut = {
      id: `s${uid()}`,
      name: title,
      url,
      loc: location,
      cat: 'c_sys',
      svgSize: 60,
    };

    const res = await runtimeSendMessage<{ success?: boolean }>({
      action: 'addShortcut',
      shortcut: newItem,
      location,
    });

    if (res?.success) {
      showStatus(`已添加到${location === 'main' ? '首页' : '应用库'}`, 'success');
    } else {
      showStatus('添加失败，请重试', 'error');
    }
  };

  void tabsQueryActive().then((tabs) => {
    const tab = tabs[0];
    if (!tab) return;

    document.getElementById('add-home')?.addEventListener('click', () => {
      void addShortcut(tab, 'main');
    });

    document.getElementById('add-library')?.addEventListener('click', () => {
      void addShortcut(tab, 'extended');
    });

    document.getElementById('open-newtab')?.addEventListener('click', () => {
      void tabsCreate(runtimeGetURL('nuetab.html')).then(() => window.close());
    });
  });
});
