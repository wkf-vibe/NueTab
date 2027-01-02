import { assetManager } from './assets';
import type { AppContext, AppState } from './context';
import { isSafeHttpUrl } from './sanitize';
import { SearchController } from './search';
import { SettingsController } from './settings';
import { ShortcutsController } from './shortcuts';
import { SidebarController } from './sidebar';
import { cloneDefaultData, DEFAULT_DATA, storageRepo } from './storage';
import type { NueTabData, Shortcut, WidgetId } from './types';
import { showToast } from './ui';
import { WeatherController } from './weather';

class NueTabApp implements AppContext {
  data: NueTabData = cloneDefaultData();
  state: AppState = {
    catFilter: DEFAULT_DATA.categories[0].id,
    dragSrc: null,
    dragType: null,
    widgetDragSrc: null,
    sidebarOpen: false,
    ctxData: null,
    suggIndex: -1,
    origInput: '',
  };

  private clockTimer: ReturnType<typeof setTimeout> | null = null;
  private sidebarSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private localMutationSeq = 0;
  private search: SearchController;
  private weather: WeatherController;
  private sidebar: SidebarController;
  private shortcuts: ShortcutsController;
  private settings: SettingsController;

  constructor() {
    this.search = new SearchController(this);
    this.weather = new WeatherController(this);
    this.sidebar = new SidebarController(this);
    this.shortcuts = new ShortcutsController(this);
    this.settings = new SettingsController(this);
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      const { data } = await storageRepo.load();
      this.data = data;
      if (!this.data.categories.some((c) => c.id === this.state.catFilter)) {
        this.state.catFilter = this.data.categories[0]?.id || 'all';
      }
    } catch (e) {
      console.error('load data failed:', e);
    }

    try {
      this.renderLayout();
    } catch (e) {
      console.error('renderLayout failed:', e);
    }
    try {
      await this.applyTheme();
    } catch (e) {
      console.error('applyTheme failed:', e);
    }
    try {
      this.setupEvents();
    } catch (e) {
      console.error('setupEvents failed:', e);
    }
    this.startClock();

    storageRepo.subscribe(
      (nextData) => {
        const isReset = nextData._resetAt > this.data._resetAt;
        if (nextData._savedAt > this.data._savedAt || isReset) {
          if (isReset) assetManager.revokeCache();
          this.localMutationSeq++;
          this.data = nextData;
          if (!this.data.categories.some((c) => c.id === this.state.catFilter)) {
            this.state.catFilter = this.data.categories[0]?.id || 'all';
          }
          this.renderLayout();
          void this.applyTheme();
        }
      },
      () => {
        void storageRepo.load().then(({ data }) => {
          if (data._savedAt >= this.data._savedAt) {
            this.localMutationSeq++;
            this.data = data;
            this.renderShortcuts();
            this.renderExtendedList();
          }
        });
      }
    );
  }

  async save(options?: { replace?: boolean }): Promise<void> {
    const seq = ++this.localMutationSeq;
    const { data: saved, resetAborted } = await storageRepo.save(this.data, options);
    if (resetAborted) {
      assetManager.revokeCache();
      this.localMutationSeq++;
      this.data = saved;
      if (!this.data.categories.some((c) => c.id === this.state.catFilter)) {
        this.state.catFilter = this.data.categories[0]?.id || 'all';
      }
      this.renderLayout();
      void this.applyTheme();
      return;
    }
    // 仅在期间无更新本地修改时回写时间戳，避免旧快照覆盖后续并发修改
    if (seq === this.localMutationSeq) {
      this.data._savedAt = saved._savedAt;
      this.data._resetAt = saved._resetAt;
    }
  }

  getIconUrl(pageUrl: string): string | null {
    if (!pageUrl || pageUrl.startsWith('ext://')) return null;
    try {
      const domain = new URL(pageUrl).hostname;
      const pattern = this.data.settings.iconSource || DEFAULT_DATA.settings.iconSource;
      return pattern.replace('{domain}', domain);
    } catch {
      return null;
    }
  }

  openLink(url: string): void {
    if (!isSafeHttpUrl(url)) {
      showToast('不支持打开此协议的链接', 'error');
      return;
    }
    window.open(url, this.data.settings.linkTarget || '_self');
  }

  renderLayout(): void {
    const root = document.getElementById('layout-root');
    if (!root) return;
    root.textContent = '';

    const order = this.data.settings.layoutOrder || DEFAULT_DATA.settings.layoutOrder;
    order.forEach((widgetId) => {
      const div = document.createElement('div');
      div.className = 'widget-block';
      div.id = widgetId;
      div.draggable = document.body.classList.contains('layout-editing');

      if (widgetId === 'widget-header') {
        const align = this.data.settings.headerAlign;
        const header = document.createElement('header');
        header.className = `header-content align-${align}`;

        const clock = document.createElement('div');
        clock.className = 'time-widget';
        clock.id = 'clock';
        clock.textContent = '00:00';

        const subCol = document.createElement('div');
        subCol.style.display = 'flex';
        subCol.style.flexDirection = 'column';
        subCol.style.alignItems = align === 'split' ? 'flex-end' : 'inherit';

        const dateEl = document.createElement('div');
        dateEl.className = 'date-widget';
        dateEl.id = 'date';
        dateEl.textContent = 'Loading...';

        const weatherEl = document.createElement('div');
        weatherEl.className = 'weather-widget';
        weatherEl.id = 'weather';
        if (!this.data.settings.showWeather) weatherEl.style.display = 'none';
        const wSpan = document.createElement('span');
        wSpan.textContent = '定位中...';
        weatherEl.appendChild(wSpan);
        weatherEl.onclick = () => this.openSettingsTab('tab-general');

        subCol.append(dateEl, weatherEl);
        header.append(clock, subCol);
        div.appendChild(header);
      } else if (widgetId === 'widget-search') {
        const wrapper = document.createElement('div');
        wrapper.className = 'search-wrapper';

        const container = document.createElement('div');
        container.className = 'search-container';

        const engineSelect = document.createElement('div');
        engineSelect.className = 'engine-select';
        engineSelect.id = 'engine-select-btn';

        const currIcon = document.createElement('img');
        currIcon.id = 'curr-engine-icon';
        currIcon.alt = '';
        currIcon.style.display = 'none';

        const drop = document.createElement('div');
        drop.className = 'engine-dropdown';
        drop.id = 'engine-drop';
        engineSelect.append(currIcon, drop);

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'search-input';
        input.id = 'search-input';
        input.placeholder = '搜索或输入网址... (Tab 切换引擎)';
        input.autocomplete = 'off';

        const kbdHint = document.createElement('span');
        kbdHint.className = 'search-kbd-hint';
        kbdHint.textContent = '/';

        container.append(engineSelect, input, kbdHint);

        const suggBox = document.createElement('div');
        suggBox.className = 'suggestions-box';
        suggBox.id = 'suggestions-box';

        wrapper.append(container, suggBox);
        div.appendChild(wrapper);
      } else if (widgetId === 'widget-grid') {
        const grid = document.createElement('div');
        grid.className = 'shortcut-grid';
        grid.id = 'main-grid';
        div.appendChild(grid);
      }

      div.addEventListener('dragstart', (e) => {
        if (!document.body.classList.contains('layout-editing')) {
          e.preventDefault();
          return;
        }
        e.dataTransfer?.setData('text/plain', widgetId);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        this.state.widgetDragSrc = div;
      });

      div.addEventListener('dragover', (e) => {
        if (!document.body.classList.contains('layout-editing')) return;
        e.preventDefault();
        if (this.state.widgetDragSrc && this.state.widgetDragSrc !== div) {
          const mid = div.getBoundingClientRect().top + div.offsetHeight / 2;
          if (e.clientY > mid) root.insertBefore(this.state.widgetDragSrc, div.nextSibling);
          else root.insertBefore(this.state.widgetDragSrc, div);
        }
      });

      div.addEventListener('dragend', () => {
        this.state.widgetDragSrc = null;
        this.data.settings.layoutOrder = Array.from(root.children).map((el) => el.id as WidgetId);
        void this.save();
      });

      root.appendChild(div);
    });

    this.bindSearchEvents();
    this.updateClockDate();
    if (this.data.settings.showWeather) void this.weather.getWeather();
    this.renderShortcuts();
  }

  renderShortcuts(): void {
    this.shortcuts.renderShortcuts();
  }
  renderExtendedTabs(): void {
    this.shortcuts.renderExtendedTabs();
  }
  renderExtendedList(): void {
    this.shortcuts.renderExtendedList();
  }
  bindSearchEvents(): void {
    this.search.bindSearchEvents();
  }
  applyTheme(): Promise<void> {
    return this.settings.applyTheme();
  }
  openSettingsTab(tabId: string): void {
    this.settings.openTab(tabId);
  }
  openSidebar(mode: 'history' | 'bookmarks'): void {
    this.sidebar.open(mode);
  }
  closeSidebar(): void {
    if (this.sidebarSearchTimer) {
      clearTimeout(this.sidebarSearchTimer);
      this.sidebarSearchTimer = null;
    }
    this.sidebar.close();
  }
  private closeDrawer(): void {
    document.getElementById('drawer-extended')?.classList.remove('open');
    const drawerSearch = document.getElementById('drawer-search') as HTMLInputElement | null;
    if (drawerSearch && drawerSearch.value) {
      drawerSearch.value = '';
      this.shortcuts.setDrawerQuery('');
    }
  }
  openEditModal(id: string | null): void {
    this.shortcuts.openEditModal(id);
  }
  openEngineEdit(id: string | null): void {
    this.search.openEngineEdit(id);
  }
  openCatEdit(id: string | null): void {
    this.shortcuts.openCatEdit(id);
  }
  renderCatList(): void {
    this.shortcuts.renderCatList();
  }
  renderEngineList(): void {
    this.search.renderEngineList();
  }

  handleShortcutClick(item: Shortcut): void {
    if (item.url === 'ext://history') this.openSidebar('history');
    else if (item.url === 'ext://bookmarks') this.openSidebar('bookmarks');
    else this.openLink(item.url);
  }

  private updateClockDate(): void {
    const d = new Date();
    const t = document.getElementById('clock');
    const dt = document.getElementById('date');
    if (t) t.textContent = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    if (dt) dt.textContent = d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
  }

  private startClock(): void {
    this.updateClockDate();
    if (this.clockTimer) clearTimeout(this.clockTimer);
    const schedule = () => {
      const now = new Date();
      const delay = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 100;
      this.clockTimer = setTimeout(() => {
        this.updateClockDate();
        schedule();
      }, delay);
    };
    schedule();
  }

  private setupEvents(): void {
    const on = (id: string, fn: () => void) => {
      const el = document.getElementById(id);
      if (el) el.onclick = fn;
    };

    on('bottom-trigger', () => document.getElementById('drawer-extended')?.classList.add('open'));
    on('close-drawer-ext', () => this.closeDrawer());
    on('btn-add', () => this.openEditModal(null));
    on('btn-settings', () => this.openSettingsTab('tab-general'));
    on('close-settings', () => document.getElementById('modal-settings')?.classList.remove('active'));
    on('close-sidebar', () => this.closeSidebar());

    document.querySelectorAll<HTMLElement>('.sidebar-item').forEach((item) => {
      item.onclick = () => {
        const tabId = item.dataset.tab;
        if (tabId) this.openSettingsTab(tabId);
      };
    });

    window.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.classList.contains('modal') && !target.classList.contains('confirm-modal')) {
        target.classList.remove('active');
      }
      if (target.id === 'sidebar-overlay') this.closeSidebar();
      if (!target.closest('.ctx-menu') && !target.closest('.list-item-row')) {
        document.getElementById('sidebar-ctx-menu')?.classList.remove('active');
      }
      if (!target.closest('.engine-select')) {
        document.getElementById('engine-drop')?.classList.remove('show');
      }
      if (!target.closest('.search-container')) {
        document.getElementById('suggestions-box')?.classList.remove('active');
      }
    });

    // 全局键盘快捷键：`/` 聚焦搜索框，`Esc` 关闭当前浮层
    document.addEventListener('keydown', (e) => {
      const active = document.activeElement as HTMLElement | null;
      const isEditing =
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable);

      if (e.key === '/' && !isEditing && !document.querySelector('.modal.active')) {
        e.preventDefault();
        const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
        searchInput?.focus();
        searchInput?.select();
        return;
      }

      if (e.key === 'Escape') {
        if (document.querySelector('.confirm-modal')) return; // 由 confirm 自身处理
        const activeModals = document.querySelectorAll('.modal.active');
        if (activeModals.length) {
          activeModals.forEach((m) => m.classList.remove('active'));
          return;
        }
        const ctxMenu = document.getElementById('sidebar-ctx-menu');
        if (ctxMenu?.classList.contains('active')) {
          ctxMenu.classList.remove('active');
          return;
        }
        if (this.state.sidebarOpen) {
          this.closeSidebar();
          return;
        }
        const drawer = document.getElementById('drawer-extended');
        if (drawer?.classList.contains('open')) {
          this.closeDrawer();
        }
      }
    });

    const layoutTog = document.getElementById('layout-edit-toggle') as HTMLInputElement | null;
    if (layoutTog) {
      layoutTog.onchange = () => {
        const enabled = layoutTog.checked;
        document.body.classList.toggle('layout-editing', enabled);
        document.querySelectorAll<HTMLElement>('.widget-block').forEach((el) => {
          el.draggable = enabled;
        });
      };
    }

    on('btn-search-city', () => void this.weather.searchCity());
    on('btn-manage-cats', () => {
      document.getElementById('modal-cats')?.classList.add('active');
      this.renderCatList();
    });

    on('btn-close-shortcut', () => document.getElementById('modal-shortcut')?.classList.remove('active'));
    on('btn-save-shortcut', () => this.shortcuts.saveShortcut());

    const modalShortcut = document.getElementById('modal-shortcut');
    modalShortcut?.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (!modalShortcut.classList.contains('active')) return;
      if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
        e.preventDefault();
        this.shortcuts.saveShortcut();
      }
    });

    const modalEngine = document.getElementById('modal-engine');
    modalEngine?.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (!modalEngine.classList.contains('active')) return;
      if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
        e.preventDefault();
        this.search.saveEngine();
      }
    });

    const modalCatEdit = document.getElementById('modal-cat-edit');
    modalCatEdit?.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (!modalCatEdit.classList.contains('active')) return;
      if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
        e.preventDefault();
        document.getElementById('btn-save-cat')?.click();
      }
    });

    const drawerSearch = document.getElementById('drawer-search') as HTMLInputElement | null;
    if (drawerSearch) {
      drawerSearch.oninput = () => this.shortcuts.setDrawerQuery(drawerSearch.value);
    }

    const sidebarSearch = document.getElementById('sidebar-search') as HTMLInputElement | null;
    if (sidebarSearch) {
      sidebarSearch.oninput = () => {
        if (this.sidebarSearchTimer) clearTimeout(this.sidebarSearchTimer);
        this.sidebarSearchTimer = setTimeout(() => {
          this.sidebarSearchTimer = null;
          this.sidebar.setSearchQuery(sidebarSearch.value);
        }, 120);
      };
    }

    const pickerSvgColor = document.getElementById('picker-svg-color') as HTMLInputElement | null;
    if (pickerSvgColor) {
      pickerSvgColor.onchange = () => {
        const txt = document.getElementById('item-svg-color') as HTMLInputElement | null;
        if (txt) txt.value = pickerSvgColor.value;
      };
    }

    on('btn-add-engine', () => this.openEngineEdit(null));
    on('btn-close-engine', () => document.getElementById('modal-engine')?.classList.remove('active'));
    on('btn-save-engine', () => this.search.saveEngine());

    on('ctx-add-home', () => this.sidebar.handleCtxAdd('main'));
    on('ctx-add-lib', () => this.sidebar.handleCtxAdd('extended'));
    on('ctx-delete', () => void this.sidebar.handleCtxDel());

    const trash = document.getElementById('trash-zone');
    if (trash) {
      trash.addEventListener('dragover', (e) => {
        e.preventDefault();
        trash.classList.add('hover');
      });
      trash.addEventListener('dragleave', () => trash.classList.remove('hover'));
      trash.addEventListener('drop', (e) => void this.shortcuts.handleTrashDrop(e));
    }

    window.addEventListener('wheel', (e) => {
      if (this.data.settings.navMode !== 'scroll') return;
      if (document.querySelector('.modal.active') || this.state.sidebarOpen) return;
      const ext = document.getElementById('drawer-extended');
      if (!ext) return;
      if (!ext.classList.contains('open') && e.deltaY > 50) ext.classList.add('open');
      else if (ext.classList.contains('open') && e.deltaY < -50) {
        const body = ext.querySelector('.drawer-body');
        if (body && body.scrollTop <= 0) this.closeDrawer();
      }
    });

    this.settings.bindEvents();
  }
}

declare global {
  interface Window {
    app?: NueTabApp;
  }
}

window.app = new NueTabApp();
