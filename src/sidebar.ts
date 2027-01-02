import { assetManager } from './assets';
import {
  bookmarksGetSubTree,
  bookmarksGetTree,
  bookmarksRemove,
  hasBookmarksApi,
  hasHistoryApi,
  historyDeleteUrl,
  historySearch,
} from './browser';
import type { AppContext, SidebarCtxData } from './context';
import { mountSanitizedSvg, uid } from './sanitize';
import type { BookmarkNode, ShortcutLoc } from './types';
import { showToast } from './ui';

const HIST_SVG =
  '<svg viewBox="0 0 24 24"><path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>';
const BM_SVG =
  '<svg viewBox="0 0 24 24"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>';
const FOLDER_SVG =
  '<svg viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>';

export class SidebarController {
  private bookmarkRootId: string | null = null;
  private navSeq = 0;
  private contentSeq = 0;
  private activeMode: 'history' | 'bookmarks' = 'history';
  private activeFolderId: string | null = null;
  private searchQuery = '';

  constructor(private ctx: AppContext) {}

  setSearchQuery(q: string): void {
    if (!this.ctx.state.sidebarOpen) return;
    this.searchQuery = q.trim().toLowerCase();
    if (this.activeMode === 'history') {
      void this.loadHistoryContent();
    } else if (this.activeFolderId) {
      void this.loadBookmarksContent(this.activeFolderId);
    }
  }

  open(mode: 'history' | 'bookmarks'): void {
    this.ctx.state.sidebarOpen = true;
    this.activeMode = mode;
    this.activeFolderId = null;
    this.searchQuery = '';
    const searchInput = document.getElementById('sidebar-search') as HTMLInputElement | null;
    if (searchInput) searchInput.value = '';
    document.getElementById('sidebar-overlay')?.classList.add('active');
    document.getElementById('right-sidebar')?.classList.add('open');
    void this.renderNav(mode);
  }

  close(): void {
    this.ctx.state.sidebarOpen = false;
    document.getElementById('sidebar-overlay')?.classList.remove('active');
    document.getElementById('right-sidebar')?.classList.remove('open');
    document.getElementById('sidebar-ctx-menu')?.classList.remove('active');
  }

  private async resolveBookmarkRootId(): Promise<string | null> {
    if (this.bookmarkRootId) return this.bookmarkRootId;
    if (!hasBookmarksApi()) return null;
    try {
      // 同时兼容 Chrome ('0') 与 Firefox ('root________')
      const tree = await bookmarksGetTree();
      if (tree.length && tree[0].id) {
        this.bookmarkRootId = tree[0].id;
        return this.bookmarkRootId;
      }
    } catch {
      return null;
    }
    return null;
  }

  private async renderNav(activeMode: 'history' | 'bookmarks'): Promise<void> {
    this.activeMode = activeMode;
    const seq = ++this.navSeq;
    const navList = document.getElementById('sidebar-nav-list');
    if (!navList) return;
    navList.textContent = '';

    const createNavItem = (text: string, iconSvg: string, mode: 'history' | 'bookmarks') => {
      const div = document.createElement('div');
      div.className = `nav-item ${activeMode === mode ? 'active' : ''}`;
      mountSanitizedSvg(div, iconSvg);
      const span = document.createElement('span');
      span.textContent = text;
      div.appendChild(span);
      div.onclick = () => {
        void this.renderNav(mode);
      };
      return div;
    };

    navList.appendChild(createNavItem('历史记录', HIST_SVG, 'history'));
    navList.appendChild(createNavItem('收藏夹', BM_SVG, 'bookmarks'));

    if (hasBookmarksApi()) {
      try {
        const tree = await bookmarksGetTree();
        if (seq !== this.navSeq) return;
        const root = tree[0];
        if (root) {
          this.bookmarkRootId = root.id;
          const renderFolders = (node: BookmarkNode, depth: number) => {
            if (!Array.isArray(node.children)) return;
            node.children.forEach((child) => {
              if (child.type === 'separator') return;
              if (!child.url && child.title) {
                const div = document.createElement('div');
                div.className = 'nav-item';
                div.style.paddingLeft = `${20 + depth * 15}px`;
                mountSanitizedSvg(div, FOLDER_SVG);
                const span = document.createElement('span');
                span.textContent = child.title;
                div.appendChild(span);
                div.onclick = () => {
                  this.activeMode = 'bookmarks';
                  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
                  div.classList.add('active');
                  void this.loadBookmarksContent(child.id);
                };
                navList.appendChild(div);
                if (depth < 1) renderFolders(child, depth + 1);
              }
            });
          };
          renderFolders(root, 0);
        }
      } catch {
        // ignore bookmark tree error
      }
    }

    if (seq !== this.navSeq) return;
    if (activeMode === 'history') {
      await this.loadHistoryContent();
    } else {
      const rootId = await this.resolveBookmarkRootId();
      if (seq === this.navSeq && rootId) await this.loadBookmarksContent(rootId);
    }
  }

  private async loadHistoryContent(): Promise<void> {
    const seq = ++this.contentSeq;
    const titleEl = document.getElementById('sidebar-content-title');
    const crumbEl = document.getElementById('sidebar-crumb');
    const list = document.getElementById('sidebar-content-list');
    if (!list) return;
    if (titleEl) titleEl.textContent = '最近访问';
    if (crumbEl) crumbEl.style.display = 'none';
    list.textContent = 'Loading...';

    if (!hasHistoryApi()) {
      list.textContent = '当前环境不支持历史记录';
      return;
    }

    let results;
    try {
      results = await historySearch(150, this.searchQuery);
    } catch {
      if (seq === this.contentSeq) list.textContent = '历史记录加载失败';
      return;
    }
    if (seq !== this.contentSeq) return;
    list.textContent = '';
    if (!results.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:20px;color:var(--theme-subtext);text-align:center';
      empty.textContent = this.searchQuery ? '未找到匹配的历史记录' : '暂无访问记录';
      list.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    results.forEach((h) => {
      if (!h.url) return;
      const url = h.url;
      const row = document.createElement('div');
      row.className = 'list-item-row';
      row.onclick = () => this.ctx.openLink(url);
      row.oncontextmenu = (e) =>
        this.openCtx(e, { type: 'history', url, title: h.title || url });

      const iconWrap = document.createElement('div');
      iconWrap.className = 'list-item-icon';
      const img = document.createElement('img');
      img.alt = '';
      iconWrap.appendChild(img);

      const content = document.createElement('div');
      content.className = 'list-item-content';
      const tDiv = document.createElement('div');
      tDiv.className = 'list-item-title';
      tDiv.textContent = h.title || url;

      const time = h.lastVisitTime
        ? new Date(h.lastVisitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      let hostname = url;
      try {
        hostname = new URL(url).hostname;
      } catch {
        // fallback to full url
      }
      const meta = document.createElement('div');
      meta.className = 'list-item-meta';
      meta.textContent = time ? `${hostname} • ${time}` : hostname;

      content.append(tDiv, meta);
      row.append(iconWrap, content);

      const iconUrl = this.ctx.getIconUrl(url);
      if (iconUrl) assetManager.loadImg(img, iconUrl);
      frag.appendChild(row);
    });
    list.appendChild(frag);
  }

  private async loadBookmarksContent(folderId: string): Promise<void> {
    this.activeFolderId = folderId;
    const seq = ++this.contentSeq;
    const titleEl = document.getElementById('sidebar-content-title');
    const crumb = document.getElementById('sidebar-crumb');
    const list = document.getElementById('sidebar-content-list');
    if (!list) return;
    if (titleEl) titleEl.textContent = '收藏夹';
    if (crumb) crumb.style.display = 'flex';
    list.textContent = 'Loading...';

    if (!hasBookmarksApi()) {
      list.textContent = '当前环境不支持收藏夹';
      return;
    }

    let nodes: BookmarkNode[];
    try {
      nodes = await bookmarksGetSubTree(folderId);
    } catch {
      if (seq === this.contentSeq) list.textContent = '无法读取该目录';
      return;
    }
    if (seq !== this.contentSeq) return;

    const node = nodes[0];
    if (!node) {
      list.textContent = '无法读取该目录';
      return;
    }

    this.updateBreadcrumb(node);
    list.textContent = '';

    // 过滤 Firefox 书签分隔符 (type === 'separator')，避免渲染成假文件夹
    let children = (node.children || []).filter((bm) => bm.type !== 'separator');
    if (this.searchQuery) {
      // 搜索模式下递归搜当前目录及子目录里的书签，方便快速定位
      const matched: BookmarkNode[] = [];
      const walk = (nodes: BookmarkNode[]) => {
        for (const item of nodes) {
          if (item.type === 'separator') continue;
          if (item.url) {
            if (
              (item.title || '').toLowerCase().includes(this.searchQuery) ||
              item.url.toLowerCase().includes(this.searchQuery)
            ) {
              matched.push(item);
            }
          } else if (Array.isArray(item.children)) {
            walk(item.children);
          }
        }
      };
      walk(children);
      children = matched;
    }
    if (!children.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:20px;color:var(--theme-subtext);text-align:center';
      empty.textContent = this.searchQuery ? '未找到匹配的书签' : '空文件夹';
      list.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    children.forEach((bm) => {
      const row = document.createElement('div');
      row.className = 'list-item-row';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'list-item-icon';

      const content = document.createElement('div');
      content.className = 'list-item-content';
      const tDiv = document.createElement('div');
      tDiv.className = 'list-item-title';
      tDiv.textContent = bm.title || bm.url || '未命名';
      const meta = document.createElement('div');
      meta.className = 'list-item-meta';

      if (bm.url) {
        const bmUrl = bm.url;
        const img = document.createElement('img');
        img.alt = '';
        iconWrap.appendChild(img);
        meta.textContent = bmUrl;
        row.onclick = () => this.ctx.openLink(bmUrl);
        row.oncontextmenu = (e) =>
          this.openCtx(e, {
            type: 'bookmark',
            id: bm.id,
            url: bmUrl,
            title: bm.title || bmUrl,
            parentId: folderId,
          });
        const iconUrl = this.ctx.getIconUrl(bmUrl);
        if (iconUrl) assetManager.loadImg(img, iconUrl);
      } else {
        mountSanitizedSvg(iconWrap, FOLDER_SVG, { fill: '#ffd700' });
        meta.textContent = '文件夹';
        row.onclick = () => void this.loadBookmarksContent(bm.id);
        row.oncontextmenu = (e) => e.preventDefault();
      }

      content.append(tDiv, meta);
      row.append(iconWrap, content);
      frag.appendChild(row);
    });
    list.appendChild(frag);
  }

  private updateBreadcrumb(node: BookmarkNode): void {
    const crumb = document.getElementById('sidebar-crumb');
    if (!crumb) return;
    crumb.textContent = '';

    if (node.parentId) {
      const backBtn = document.createElement('span');
      backBtn.className = 'crumb-item';
      backBtn.textContent = '⬅ 返回';
      backBtn.onclick = () => void this.loadBookmarksContent(node.parentId!);
      crumb.appendChild(backBtn);

      const sep = document.createElement('span');
      sep.textContent = ' | ';
      sep.style.opacity = '0.5';
      crumb.appendChild(sep);
    }

    const curr = document.createElement('span');
    curr.textContent = node.title || '根目录';
    crumb.appendChild(curr);
  }

  private openCtx(e: MouseEvent, data: SidebarCtxData): void {
    e.preventDefault();
    e.stopPropagation();
    this.ctx.state.ctxData = data;
    const menu = document.getElementById('sidebar-ctx-menu');
    if (!menu) return;
    let x = e.clientX;
    let y = e.clientY;
    if (x + 160 > window.innerWidth) x = window.innerWidth - 170;
    if (y + 120 > window.innerHeight) y = window.innerHeight - 130;
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    menu.classList.add('active');
  }

  handleCtxAdd(targetLoc: ShortcutLoc): void {
    const data = this.ctx.state.ctxData;
    if (!data?.url) return;
    const cat =
      this.ctx.state.catFilter === 'all'
        ? this.ctx.data.categories[0]?.id || 'c_sys'
        : this.ctx.state.catFilter;
    this.ctx.data.shortcuts.push({
      id: `s${uid()}`,
      name: data.title || data.url,
      url: data.url,
      icon: '',
      iconColor: '',
      loc: targetLoc,
      cat,
      svgSize: 60,
    });
    void this.ctx.save();
    if (targetLoc === 'main' || targetLoc === 'both') this.ctx.renderShortcuts();
    if (targetLoc === 'extended' || targetLoc === 'both') this.ctx.renderExtendedList();
    document.getElementById('sidebar-ctx-menu')?.classList.remove('active');
    showToast(`已添加到${targetLoc === 'main' ? '主页' : '应用库'}`, 'success');
  }

  async handleCtxDel(): Promise<void> {
    const data = this.ctx.state.ctxData;
    if (!data) return;
    try {
      if (data.type === 'history') {
        await historyDeleteUrl(data.url);
        await this.loadHistoryContent();
      } else if (data.type === 'bookmark' && data.id) {
        await bookmarksRemove(data.id);
        const targetParent = data.parentId || (await this.resolveBookmarkRootId());
        if (targetParent) await this.loadBookmarksContent(targetParent);
      }
      showToast('已删除', 'info');
    } catch {
      showToast('删除失败，请重试', 'error');
    } finally {
      document.getElementById('sidebar-ctx-menu')?.classList.remove('active');
    }
  }
}
