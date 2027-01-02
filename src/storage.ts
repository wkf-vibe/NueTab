import {
  hasExtensionStorage,
  onStorageChanged,
  storageGet,
  storageRemove,
  storageSet,
} from './browser';
import { isSafeCssColorValue, isSafeHttpUrl, isSafeLinkUrl, sanitizeSvg, uid } from './sanitize';
import type {
  BgFit,
  BgType,
  Category,
  Engine,
  HeaderAlign,
  IncomingShortcut,
  LinkTarget,
  NavMode,
  NueTabData,
  SearchStyle,
  Settings,
  Shortcut,
  ShortcutLoc,
  WidgetId,
} from './types';

export const STORAGE_KEY = 'nuetab_ult_data';
export const PENDING_SHORTCUTS_KEY = 'nuetab_pending_shortcuts';
export const WEATHER_CACHE_KEY = 'nuetab_weather_cache';
export const LEGACY_MIGRATED_KEY = 'nuetab_legacy_migrated';

const VALID_WIDGETS: readonly WidgetId[] = ['widget-header', 'widget-search', 'widget-grid'];
const VALID_BG_TYPES: readonly BgType[] = ['bing', 'color', 'image', 'video'];
const VALID_BG_FITS: readonly BgFit[] = ['cover', 'contain', 'repeat'];
const VALID_NAV_MODES: readonly NavMode[] = ['scroll', 'click'];
const VALID_HEADER_ALIGNS: readonly HeaderAlign[] = ['left', 'center', 'right', 'split'];
const VALID_LINK_TARGETS: readonly LinkTarget[] = ['_self', '_blank'];
const VALID_SEARCH_STYLES: readonly SearchStyle[] = ['dark', 'light', 'glass'];
const VALID_LOCS: readonly ShortcutLoc[] = ['main', 'extended', 'both'];

export const DEFAULT_DATA: NueTabData = {
  _savedAt: 0,
  _resetAt: 0,
  settings: {
    gridCols: 6,
    iconRadius: 20,
    iconOpacity: 20,
    bgBlur: 0,
    widgetGap: 4,
    gridPadding: 0,
    pagePadH: 5,
    bgType: 'bing',
    bgValue: '',
    bgFit: 'cover',
    navMode: 'scroll',
    headerAlign: 'right',
    linkTarget: '_self',
    searchStyle: 'dark',
    searchRadius: 18,
    searchSuggestions: true,
    showWeather: true,
    hideShortcutLabels: false,
    iconSource: 'https://www.google.com/s2/favicons?domain={domain}&sz=128',
    timeColor: 'linear-gradient(to bottom, #fff, #ccc)',
    dateColor: 'rgba(255,255,255,0.8)',
    weatherColor: '#ffffff',
    accentColor: '#00f2ea',
    weather: { city: 'Beijing', lat: 39.9, lon: 116.4 },
    currEngine: 'baidu',
    layoutOrder: ['widget-header', 'widget-search', 'widget-grid'],
  },
  engines: [
    { id: 'baidu', name: 'Baidu', url: 'https://www.baidu.com/s?wd=%s', icon: '' },
    { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', icon: '' },
    { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', icon: '' },
  ],
  categories: [
    {
      id: 'c_sys',
      name: '系统',
      icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/></svg>',
    },
    {
      id: 'c_work',
      name: '办公',
      icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z"/></svg>',
    },
  ],
  shortcuts: [
    {
      id: 's_hist',
      name: '历史记录',
      url: 'ext://history',
      cat: 'c_sys',
      loc: 'main',
      icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>',
      iconColor: '#ffbb00',
      svgSize: 60,
    },
    {
      id: 's_bm',
      name: '收藏夹',
      url: 'ext://bookmarks',
      cat: 'c_sys',
      loc: 'main',
      icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>',
      iconColor: '#00f2ea',
      svgSize: 60,
    },
  ],
};

export function cloneDefaultData(): NueTabData {
  return JSON.parse(JSON.stringify(DEFAULT_DATA)) as NueTabData;
}

function asEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

function asFiniteNumber(val: unknown, fallback: number): number {
  const num = typeof val === 'number' || (typeof val === 'string' && val.trim() !== '') ? Number(val) : NaN;
  return Number.isFinite(num) ? num : fallback;
}

function cleanIcon(icon: unknown): string {
  if (typeof icon !== 'string') return '';
  return icon.trim().startsWith('<svg') ? sanitizeSvg(icon) : icon;
}

export function normalizeData(raw: unknown): NueTabData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const def = DEFAULT_DATA.settings;
  const rs =
    input.settings && typeof input.settings === 'object' && !Array.isArray(input.settings)
      ? (input.settings as Record<string, unknown>)
      : {};

  let layoutOrder: WidgetId[] = [...def.layoutOrder];
  if (Array.isArray(rs.layoutOrder)) {
    const seen = new Set<WidgetId>();
    const filtered: WidgetId[] = [];
    for (const item of rs.layoutOrder) {
      if (typeof item === 'string' && (VALID_WIDGETS as readonly string[]).includes(item)) {
        const w = item as WidgetId;
        if (!seen.has(w)) {
          seen.add(w);
          filtered.push(w);
        }
      }
    }
    for (const id of def.layoutOrder) {
      if (!seen.has(id)) filtered.push(id);
    }
    layoutOrder = filtered;
  }

  const rw =
    rs.weather && typeof rs.weather === 'object' && !Array.isArray(rs.weather)
      ? (rs.weather as Record<string, unknown>)
      : {};

  const settings: Settings = {
    gridCols: asFiniteNumber(rs.gridCols, def.gridCols),
    iconRadius: asFiniteNumber(rs.iconRadius, def.iconRadius),
    iconOpacity: asFiniteNumber(rs.iconOpacity, def.iconOpacity),
    bgBlur: asFiniteNumber(rs.bgBlur, def.bgBlur),
    widgetGap: asFiniteNumber(rs.widgetGap, def.widgetGap),
    gridPadding: asFiniteNumber(rs.gridPadding, def.gridPadding),
    pagePadH: asFiniteNumber(rs.pagePadH, def.pagePadH),
    bgType: asEnum(rs.bgType, VALID_BG_TYPES, def.bgType),
    bgValue:
      typeof rs.bgValue === 'string' &&
      (asEnum(rs.bgType, VALID_BG_TYPES, def.bgType) !== 'color' || isSafeCssColorValue(rs.bgValue))
        ? rs.bgValue
        : def.bgValue,
    bgFit: asEnum(rs.bgFit, VALID_BG_FITS, def.bgFit),
    navMode: asEnum(rs.navMode, VALID_NAV_MODES, def.navMode),
    headerAlign: asEnum(rs.headerAlign, VALID_HEADER_ALIGNS, def.headerAlign),
    linkTarget: asEnum(rs.linkTarget, VALID_LINK_TARGETS, def.linkTarget),
    searchStyle: asEnum(rs.searchStyle, VALID_SEARCH_STYLES, def.searchStyle),
    searchRadius: asFiniteNumber(rs.searchRadius, def.searchRadius),
    searchSuggestions: typeof rs.searchSuggestions === 'boolean' ? rs.searchSuggestions : def.searchSuggestions,
    showWeather: typeof rs.showWeather === 'boolean' ? rs.showWeather : def.showWeather,
    hideShortcutLabels: typeof rs.hideShortcutLabels === 'boolean' ? rs.hideShortcutLabels : def.hideShortcutLabels,
    iconSource: typeof rs.iconSource === 'string' ? rs.iconSource : def.iconSource,
    timeColor: isSafeCssColorValue(rs.timeColor) && rs.timeColor.trim() ? rs.timeColor : def.timeColor,
    dateColor: isSafeCssColorValue(rs.dateColor) && rs.dateColor.trim() ? rs.dateColor : def.dateColor,
    weatherColor: isSafeCssColorValue(rs.weatherColor) && rs.weatherColor.trim() ? rs.weatherColor : def.weatherColor,
    accentColor: isSafeCssColorValue(rs.accentColor) && rs.accentColor.trim() ? rs.accentColor : def.accentColor,
    weather: {
      city: typeof rw.city === 'string' && rw.city.trim() ? rw.city : def.weather.city,
      lat: asFiniteNumber(rw.lat, def.weather.lat),
      lon: asFiniteNumber(rw.lon, def.weather.lon),
    },
    currEngine: typeof rs.currEngine === 'string' ? rs.currEngine : def.currEngine,
    layoutOrder,
  };

  const rawEngines = Array.isArray(input.engines) ? input.engines : DEFAULT_DATA.engines;
  let engines: Engine[] = rawEngines
    .filter((e): e is Record<string, unknown> =>
      Boolean(
        e &&
          typeof e === 'object' &&
          isSafeHttpUrl((e as Record<string, unknown>).url) &&
          typeof (e as Record<string, unknown>).name === 'string'
      )
    )
    .map((e, i) => ({
      id: typeof e.id === 'string' && e.id ? e.id : `eng${uid()}${i}`,
      name: String(e.name),
      url: String(e.url).trim(),
      icon: cleanIcon(e.icon),
    }));
  if (!engines.length) engines = JSON.parse(JSON.stringify(DEFAULT_DATA.engines)) as Engine[];

  const rawCategories = Array.isArray(input.categories) ? input.categories : DEFAULT_DATA.categories;
  let categories: Category[] = rawCategories
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && typeof (c as Record<string, unknown>).name === 'string' && (c as Record<string, unknown>).name))
    .map((c, i) => ({
      id: typeof c.id === 'string' && c.id ? c.id : `c${uid()}${i}`,
      name: String(c.name),
      icon: cleanIcon(c.icon) || DEFAULT_DATA.categories[0].icon,
    }));
  if (!categories.length) categories = JSON.parse(JSON.stringify(DEFAULT_DATA.categories)) as Category[];

  const rawShortcuts = Array.isArray(input.shortcuts) ? input.shortcuts : [];
  const shortcuts: Shortcut[] = rawShortcuts
    .filter((s): s is Record<string, unknown> =>
      Boolean(s && typeof s === 'object' && isSafeLinkUrl((s as Record<string, unknown>).url))
    )
    .map((s, i) => {
      const url = String(s.url).trim();
      let loc = asEnum(s.loc, VALID_LOCS, 'main');
      if (url === 'ext://history' || url === 'ext://bookmarks') loc = 'main';
      const cat = typeof s.cat === 'string' && categories.some((c) => c.id === s.cat) ? s.cat : categories[0].id;
      return {
        id: typeof s.id === 'string' && s.id ? s.id : `s${uid()}${i}`,
        name: typeof s.name === 'string' && s.name ? s.name : url,
        url,
        icon: cleanIcon(s.icon),
        iconColor: typeof s.iconColor === 'string' ? s.iconColor : '',
        svgSize: asFiniteNumber(s.svgSize, 60),
        cat,
        loc,
      };
    });

  return {
    _savedAt: typeof input._savedAt === 'number' && Number.isFinite(input._savedAt) ? input._savedAt : 0,
    _resetAt: typeof input._resetAt === 'number' && Number.isFinite(input._resetAt) ? input._resetAt : 0,
    settings,
    engines,
    categories,
    shortcuts,
  };
}

export function validateImportedJson(raw: unknown): NueTabData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.shortcuts)) return null;
  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) return null;
  return normalizeData(obj);
}

export function addShortcutToData(
  data: NueTabData,
  incoming: IncomingShortcut
): { duplicate: boolean; item: Shortcut } | null {
  const normalized = normalizeData({ categories: data.categories, shortcuts: [incoming] });
  const item = normalized?.shortcuts[0];
  if (!item) return null;
  if (data.categories.length && !data.categories.some((c) => c.id === item.cat)) {
    item.cat = data.categories[0].id;
  }
  if (data.shortcuts.some((s) => s.url === item.url)) {
    return { duplicate: true, item };
  }
  data.shortcuts.push(item);
  return { duplicate: false, item };
}

/**
 * 统一存储仓库：以 chrome.storage.local / browser.storage.local 为单一数据源，
 * 首次加载时自动迁移旧版 localStorage 数据，并通过 onChanged 跨标签页同步。
 */
export class StorageRepository {
  private lockChain: Promise<unknown> = Promise.resolve();

  withLock<T>(fn: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      return navigator.locks.request('nuetab_storage_lock', () => fn()) as Promise<T>;
    }
    const next = this.lockChain.then(fn, fn);
    this.lockChain = next.catch(() => undefined);
    return next;
  }

  private readLegacyLocalStorage(): NueTabData | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalizeData(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  private writeFallbackLocalStorage(data: NueTabData): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors in fallback mode
    }
  }

  async load(): Promise<{ data: NueTabData; migrated: boolean }> {
    return this.withLock(async () => {
      if (!hasExtensionStorage()) {
        const local = this.readLegacyLocalStorage();
        return { data: local || cloneDefaultData(), migrated: false };
      }

      const res = await storageGet<{
        nuetab_ult_data?: string | NueTabData;
        nuetab_pending_shortcuts?: IncomingShortcut[];
        nuetab_legacy_migrated?: boolean;
      }>([STORAGE_KEY, PENDING_SHORTCUTS_KEY, LEGACY_MIGRATED_KEY]);

      let stored: NueTabData | null = null;
      if (res[STORAGE_KEY]) {
        try {
          const parsed =
            typeof res[STORAGE_KEY] === 'string' ? JSON.parse(res[STORAGE_KEY] as string) : res[STORAGE_KEY];
          stored = normalizeData(parsed);
        } catch {
          stored = null;
        }
      }

      const alreadyMigrated = Boolean(res[LEGACY_MIGRATED_KEY]);
      const legacy = alreadyMigrated ? null : this.readLegacyLocalStorage();
      let data: NueTabData;
      let needPersist = false;
      let migrated = false;

      if (stored && legacy) {
        // 升级迁移（仅首次执行一次）：优先保留更新的一方或旧版无时间戳 localStorage 样式，并保留 localStorage 不删除
        const legacyTs = legacy._savedAt || 0;
        const storedTs = stored._savedAt || 0;
        if (legacyTs > storedTs || (legacyTs === 0 && storedTs === 0)) {
          data = legacy;
          stored.shortcuts.forEach((s) => addShortcutToData(data, s));
        } else {
          data = stored;
          legacy.shortcuts.forEach((s) => addShortcutToData(data, s));
        }
        needPersist = true;
        migrated = true;
      } else if (stored) {
        data = stored;
        if (!data._savedAt) needPersist = true;
      } else if (legacy) {
        data = legacy;
        needPersist = true;
        migrated = true;
      } else {
        data = cloneDefaultData();
      }

      const pending = Array.isArray(res[PENDING_SHORTCUTS_KEY]) ? res[PENDING_SHORTCUTS_KEY]! : [];
      const ackUrls: string[] = [];
      for (const item of pending) {
        if (!item?.url) continue;
        const added = addShortcutToData(data, item);
        if (added) {
          ackUrls.push(added.item.url);
          if (!added.duplicate) needPersist = true;
        }
      }

      if (needPersist || migrated) {
        data._savedAt = Math.max(Date.now(), (data._savedAt || 0) + 1);
        const payload: Record<string, unknown> = { [STORAGE_KEY]: JSON.stringify(data) };
        if (migrated) payload[LEGACY_MIGRATED_KEY] = true;
        await storageSet(payload);
      }

      // 保留旧 localStorage 作为只读兜底备份，不在迁移时删除（仅在用户主动重置时清理）

      if (ackUrls.length) {
        const ackSet = new Set(ackUrls);
        const remaining = pending.filter((s) => s && !ackSet.has(s.url));
        await storageSet({ [PENDING_SHORTCUTS_KEY]: remaining });
      }

      return { data, migrated };
    });
  }

  async save(data: NueTabData, options?: { replace?: boolean }): Promise<{ data: NueTabData; resetAborted: boolean }> {
    return this.withLock(async () => {
      let stored: NueTabData | null = null;
      if (hasExtensionStorage()) {
        const res = await storageGet<{ nuetab_ult_data?: string | NueTabData }>([STORAGE_KEY]);
        if (res[STORAGE_KEY]) {
          try {
            const parsed =
              typeof res[STORAGE_KEY] === 'string' ? JSON.parse(res[STORAGE_KEY] as string) : res[STORAGE_KEY];
            stored = normalizeData(parsed);
          } catch {
            stored = null;
          }
        }
      } else {
        stored = this.readLegacyLocalStorage();
      }

      // 防止已打开的旧标签页在其它标签页执行「完全重置」后复活旧配置
      if (!options?.replace && stored && (stored._resetAt || 0) > (data._resetAt || 0)) {
        return { data: stored, resetAborted: true };
      }

      const next: NueTabData = JSON.parse(JSON.stringify(data));
      const prevTs = Math.max(next._savedAt || 0, stored?._savedAt || 0);
      next._savedAt = Math.max(Date.now(), prevTs + 1);
      if (hasExtensionStorage()) {
        const payload: Record<string, unknown> = { [STORAGE_KEY]: JSON.stringify(next) };
        if (options?.replace) payload[LEGACY_MIGRATED_KEY] = true;
        await storageSet(payload);
      } else {
        this.writeFallbackLocalStorage(next);
      }
      return { data: next, resetAborted: false };
    });
  }

  async reset(): Promise<NueTabData> {
    return this.withLock(async () => {
      const fresh = cloneDefaultData();
      const ts = Date.now();
      fresh._savedAt = ts;
      fresh._resetAt = ts;
      if (hasExtensionStorage()) {
        await storageSet({ [STORAGE_KEY]: JSON.stringify(fresh), [LEGACY_MIGRATED_KEY]: true });
        await storageRemove([PENDING_SHORTCUTS_KEY, WEATHER_CACHE_KEY]);
      } else {
        this.writeFallbackLocalStorage(fresh);
      }
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(WEATHER_CACHE_KEY);
        } catch {
          // ignore
        }
      }
      return fresh;
    });
  }

  subscribe(onDataChange: (next: NueTabData) => void, onPendingChange: () => void): void {
    onStorageChanged((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEY]?.newValue) {
        try {
          const val = changes[STORAGE_KEY].newValue;
          const parsed = typeof val === 'string' ? JSON.parse(val) : val;
          const normalized = normalizeData(parsed);
          if (normalized) onDataChange(normalized);
        } catch {
          // ignore malformed storage change
        }
      }
      const nextPending = changes[PENDING_SHORTCUTS_KEY]?.newValue;
      if (Array.isArray(nextPending) && nextPending.length > 0) {
        onPendingChange();
      }
    });
  }
}

export const storageRepo = new StorageRepository();
