import type { NueTabData, Shortcut } from './types';

export interface SidebarCtxData {
  type: 'history' | 'bookmark';
  url: string;
  title: string;
  id?: string;
  parentId?: string;
}

export interface AppState {
  catFilter: string;
  dragSrc: HTMLElement | number | null;
  dragType: 'item' | 'cat' | null;
  widgetDragSrc: HTMLElement | null;
  sidebarOpen: boolean;
  ctxData: SidebarCtxData | null;
  suggIndex: number;
  origInput: string;
}

export interface AppContext {
  data: NueTabData;
  state: AppState;
  save(options?: { replace?: boolean }): Promise<void>;
  getIconUrl(pageUrl: string): string | null;
  openLink(url: string): void;
  renderLayout(): void;
  renderShortcuts(): void;
  renderExtendedTabs(): void;
  renderExtendedList(): void;
  bindSearchEvents(): void;
  applyTheme(): Promise<void>;
  openSettingsTab(tabId: string): void;
  openSidebar(mode: 'history' | 'bookmarks'): void;
  closeSidebar(): void;
  openEditModal(id: string | null): void;
  openEngineEdit(id: string | null): void;
  openCatEdit(id: string | null): void;
  renderCatList(): void;
  renderEngineList(): void;
  handleShortcutClick(item: Shortcut): void;
}
