import { runtimeGetURL, runtimeSendMessage, storageGet, tabsCreate, tabsQueryActive } from './browser';
import { isSafeHttpUrl, uid } from './sanitize';
import { DEFAULT_DATA, normalizeData, STORAGE_KEY } from './storage';
import type { Category, IncomingShortcut, ShortcutLoc } from './types';

function isAllowedTabUrl(url: string): boolean {
  return isSafeHttpUrl(url);
}

async function loadCategories(): Promise<Category[]> {
  try {
    const res = await storageGet<{ nuetab_ult_data?: string | Record<string, unknown> }>([STORAGE_KEY]);
    if (res[STORAGE_KEY]) {
      const parsed =
        typeof res[STORAGE_KEY] === 'string' ? JSON.parse(res[STORAGE_KEY] as string) : res[STORAGE_KEY];
      const normalized = normalizeData(parsed);
      if (normalized?.categories.length) return normalized.categories;
    }
  } catch {
    // fallback to default categories
  }
  return DEFAULT_DATA.categories;
}

document.addEventListener('DOMContentLoaded', () => {
  const statusEl = document.getElementById('status');
  const titleEl = document.getElementById('page-title');
  const hostEl = document.getElementById('page-host');
  const catSelect = document.getElementById('popup-cat') as HTMLSelectElement | null;
  let statusTimer: ReturnType<typeof setTimeout> | undefined;

  const showStatus = (msg: string, type: 'success' | 'error') => {
    if (!statusEl) return;
    clearTimeout(statusTimer);
    statusEl.textContent = msg;
    statusEl.className = `status ${type}`;
    statusTimer = setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'status';
    }, 2000);
  };

  // 打开新标签页不依赖当前活动 tab，独立绑定
  document.getElementById('open-newtab')?.addEventListener('click', () => {
    void tabsCreate(runtimeGetURL('nuetab.html')).then(() => window.close());
  });

  const catsReady = loadCategories().then((cats) => {
    if (!catSelect) return cats;
    catSelect.textContent = '';
    cats.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      catSelect.appendChild(opt);
    });
    return cats;
  });

  const addShortcut = async (tab: { url?: string; title?: string }, location: ShortcutLoc) => {
    const url = tab.url || '';
    const title = tab.title || 'Untitled';
    if (!url || !isAllowedTabUrl(url)) {
      showStatus('无法添加此页面', 'error');
      return;
    }

    const cats = await catsReady;
    const selectedCat = catSelect?.value || cats[0]?.id || DEFAULT_DATA.categories[0].id;
    const newItem: IncomingShortcut = {
      id: `s${uid()}`,
      name: title,
      url,
      loc: location,
      cat: selectedCat,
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
    if (!tab) {
      if (titleEl) titleEl.textContent = '无法读取当前页面';
      return;
    }

    if (titleEl) titleEl.textContent = tab.title || '未命名页面';
    if (hostEl) {
      try {
        hostEl.textContent = tab.url ? new URL(tab.url).hostname || tab.url : '-';
      } catch {
        hostEl.textContent = tab.url || '-';
      }
    }

    document.getElementById('add-home')?.addEventListener('click', () => {
      void addShortcut(tab, 'main');
    });

    document.getElementById('add-library')?.addEventListener('click', () => {
      void addShortcut(tab, 'extended');
    });
  });
});
