function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function sanitizeSvg(svg) {
    if (typeof svg !== 'string' || !svg.trim().startsWith('<svg')) return '';
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') return '';
    const allowedTags = new Set(['svg', 'g', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'title']);
    const allowedAttrs = new Set(['viewbox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule', 'd', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'transform', 'opacity', 'points', 'rx', 'ry', 'xmlns']);
    const isSafeAttr = (name, value) => allowedAttrs.has(name.toLowerCase()) && !/javascript:|expression\s*\(|url\s*\(/i.test(value);
    Array.from(root.attributes).forEach(a => { if (!isSafeAttr(a.name, a.value)) root.removeAttribute(a.name); });
    const clean = (node) => {
        Array.from(node.children).forEach(child => {
            if (!allowedTags.has(child.nodeName.toLowerCase())) { child.remove(); return; }
            Array.from(child.attributes).forEach(a => { if (!isSafeAttr(a.name, a.value)) child.removeAttribute(a.name); });
            clean(child);
        });
    };
    clean(root);
    return new XMLSerializer().serializeToString(root);
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/**
 * 资产管理器
 */
class AssetManager {
    constructor() {
        this.dbName = 'NueTabDB'; this.storeName = 'assets'; this.db = null;
        this._ready = this.init();
    }
    async init() {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = e => { if(!e.target.result.objectStoreNames.contains(this.storeName)) e.target.result.createObjectStore(this.storeName); };
            req.onsuccess = e => { this.db = e.target.result; resolve(); };
            req.onerror = () => resolve();
        });
    }
    loadImg(imgEl, url, letterEl) {
        if (!url || !imgEl) return;
        if (url.startsWith('chrome-extension://') || url.startsWith('moz-extension://') || url.startsWith('chrome://')) {
            imgEl.src = url; imgEl.style.display = 'block';
            if(letterEl) letterEl.style.display = 'none';
            return;
        }
        if(letterEl) letterEl.style.display = 'flex'; imgEl.style.display = 'none';
        const applySrc = (src) => {
            imgEl.src = src;
            imgEl.onload = () => { if(letterEl) letterEl.style.display = 'none'; imgEl.style.display='block'; };
            imgEl.onerror = () => { imgEl.style.display = 'none'; if(letterEl) letterEl.style.display = 'flex'; };
        };
        if(url.startsWith('data:') || url.startsWith('http')) applySrc(url);
    }
    async clear() {
        if(!this.db) return;
        this.db.transaction(this.storeName, 'readwrite').objectStore(this.storeName).clear();
        alert('缓存已清理'); this.updateStat();
    }
    updateStat() {
        if(!this.db) return;
        const req = this.db.transaction(this.storeName, 'readonly').objectStore(this.storeName).count();
        req.onsuccess = () => { const el = document.getElementById('cache-stat'); if(el) el.innerText = `${req.result} 个项目`; };
    }
}
const assetManager = new AssetManager();

const DEFAULT_DATA = {
    settings: {
        gridCols: 6, iconRadius: 20, iconOpacity: 20, bgBlur: 0, 
        widgetGap: 4, gridPadding: 0, pagePadH: 5,
        bgType: 'bing', bgValue: '', bgFit: 'cover',
        navMode: 'scroll', headerAlign: 'right', linkTarget: '_self',
        searchStyle: 'dark', searchRadius: 18, 
        searchSuggestions: true, 
        showWeather: true,
        iconSource: 'https://www.google.com/s2/favicons?domain={domain}&sz=128',
        timeColor: 'linear-gradient(to bottom, #fff, #ccc)',
        dateColor: 'rgba(255,255,255,0.8)',
        weatherColor: '#ffffff',
        weather: { city: 'Beijing', lat: 39.9, lon: 116.4 },
        currEngine: 'baidu',
        layoutOrder: ['widget-header', 'widget-search', 'widget-grid']
    },
    engines: [
        { id: 'baidu', name: 'Baidu', url: 'https://www.baidu.com/s?wd=%s', icon: '' },
        { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=%s', icon: '' },
        { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=%s', icon: '' }
    ],
    categories: [
        { id: 'c_sys', name: '系统', icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/></svg>' },
        { id: 'c_work', name: '办公', icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z"/></svg>' }
    ],
    shortcuts: [
        { id: 's_hist', name: '历史记录', url: 'ext://history', cat: 'c_sys', loc: 'main', icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>', iconColor: '#ffbb00', svgSize: 60 },
        { id: 's_bm', name: '收藏夹', url: 'ext://bookmarks', cat: 'c_sys', loc: 'main', icon: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>', iconColor: '#00f2ea', svgSize: 60 }
    ]
};

class NueTab {
    constructor() {
        this.loadData();
        this.state = {
            catFilter: this.data.categories[0]?.id || 'all',
            dragSrc: null,
            dragType: null,
            widgetDragSrc: null,
            sidebarOpen: false,
            ctxData: null,
            suggIndex: -1
        };
        try { this.init(); } catch (e) { console.error(e); }
    }
    normalizeData(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
        const d = { settings: {}, engines: [], categories: [], shortcuts: [] };
        d._savedAt = typeof data._savedAt === 'number' ? data._savedAt : 0;
        d._resetAt = typeof data._resetAt === 'number' ? data._resetAt : 0;
        const rawSettings = (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) ? data.settings : {};
        const def = DEFAULT_DATA.settings;
        const cleanSettings = {};
        const validWidgets = new Set(def.layoutOrder);
        for (const k in def) {
            const defVal = def[k];
            const val = rawSettings[k];
            if (k === 'layoutOrder') {
                if (Array.isArray(val)) {
                    const seen = new Set();
                    const filtered = val.filter(id => typeof id === 'string' && validWidgets.has(id) && !seen.has(id) && seen.add(id));
                    def.layoutOrder.forEach(id => { if (!seen.has(id)) filtered.push(id); });
                    cleanSettings[k] = filtered;
                } else {
                    cleanSettings[k] = [...defVal];
                }
            } else if (k === 'weather') {
                const w = (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
                cleanSettings[k] = {
                    city: (typeof w.city === 'string' && w.city.trim()) ? w.city : defVal.city,
                    lat: (typeof w.lat === 'number' && Number.isFinite(w.lat)) ? w.lat : defVal.lat,
                    lon: (typeof w.lon === 'number' && Number.isFinite(w.lon)) ? w.lon : defVal.lon
                };
            } else if (typeof defVal === 'number') {
                const num = (typeof val === 'number' || (typeof val === 'string' && val.trim() !== '')) ? Number(val) : NaN;
                cleanSettings[k] = Number.isFinite(num) ? num : defVal;
            } else if (typeof defVal === 'boolean') {
                cleanSettings[k] = (typeof val === 'boolean') ? val : defVal;
            } else {
                cleanSettings[k] = (typeof val === 'string') ? val : defVal;
            }
        }
        d.settings = cleanSettings;
        const cleanIcon = (icon) => (typeof icon === 'string' && icon.startsWith('<svg')) ? sanitizeSvg(icon) : (typeof icon === 'string' ? icon : '');
        d.engines = (Array.isArray(data.engines) ? data.engines : DEFAULT_DATA.engines)
            .filter(e => e && typeof e.url === 'string' && e.url && typeof e.name === 'string')
            .map((e, i) => ({ id: (typeof e.id === 'string' && e.id) ? e.id : 'eng' + uid() + i, name: e.name, url: e.url, icon: cleanIcon(e.icon) }));
        if (!d.engines.length) d.engines = JSON.parse(JSON.stringify(DEFAULT_DATA.engines));
        d.categories = (Array.isArray(data.categories) ? data.categories : DEFAULT_DATA.categories)
            .filter(c => c && typeof c.name === 'string' && c.name)
            .map((c, i) => ({ id: (typeof c.id === 'string' && c.id) ? c.id : 'c' + uid() + i, name: c.name, icon: cleanIcon(c.icon) || DEFAULT_DATA.categories[0].icon }));
        if (!d.categories.length) d.categories = JSON.parse(JSON.stringify(DEFAULT_DATA.categories));
        d.shortcuts = (Array.isArray(data.shortcuts) ? data.shortcuts : [])
            .filter(s => s && typeof s.url === 'string' && s.url)
            .map((s, i) => {
                let loc = ['main', 'extended', 'both'].includes(s.loc) ? s.loc : 'main';
                if (s.url === 'ext://history' || s.url === 'ext://bookmarks') loc = 'main';
                return {
                    id: (typeof s.id === 'string' && s.id) ? s.id : 's' + uid() + i,
                    name: (typeof s.name === 'string' && s.name) ? s.name : s.url,
                    url: s.url,
                    icon: cleanIcon(s.icon),
                    iconColor: (typeof s.iconColor === 'string') ? s.iconColor : '',
                    svgSize: Number(s.svgSize) || 60,
                    cat: d.categories.some(c => c.id === s.cat) ? s.cat : d.categories[0].id,
                    loc
                };
            });
        return d;
    }
    loadData() {
        let loaded = null;
        try {
            const raw = localStorage.getItem('nuetab_ult_data');
            if (raw) loaded = JSON.parse(raw);
        } catch (e) { loaded = null; }
        const normalized = this.normalizeData(loaded);
        this._hasLocalData = Boolean(normalized);
        this.data = normalized || JSON.parse(JSON.stringify(DEFAULT_DATA));
        this._baseSnapshot = JSON.parse(JSON.stringify(this.data));
    }
    async init() {
        this.renderLayout();
        await this.applyTheme();
        this.setupEvents();
        this.syncFromStorage();
    }
    withStorageLock(fn) {
        if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) {
            return navigator.locks.request('nuetab_storage_lock', fn);
        }
        this._storageLock = (this._storageLock || Promise.resolve()).then(fn, fn);
        return this._storageLock;
    }
    readLatestPersisted() {
        return new Promise((resolve) => {
            let localParsed = null;
            try {
                const raw = localStorage.getItem('nuetab_ult_data');
                if (raw) localParsed = this.normalizeData(JSON.parse(raw));
            } catch (e) { localParsed = null; }

            if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
                return resolve({ latest: localParsed, local: localParsed, stored: null, pending: [] });
            }
            chrome.storage.local.get(['nuetab_ult_data', 'nuetab_pending_shortcuts'], (result) => {
                let storedParsed = null;
                try {
                    if (result && result.nuetab_ult_data) {
                        storedParsed = this.normalizeData(JSON.parse(result.nuetab_ult_data));
                    }
                } catch (e) { storedParsed = null; }
                const pending = Array.isArray(result && result.nuetab_pending_shortcuts) ? result.nuetab_pending_shortcuts : [];
                let latest = localParsed;
                if (storedParsed && (!localParsed || (storedParsed._savedAt || 0) > (localParsed._savedAt || 0))) {
                    latest = storedParsed;
                }
                resolve({ latest, local: localParsed, stored: storedParsed, pending });
            });
        });
    }
    mergeById(baseList, latestList, localList, dedupeKey) {
        const baseArr = Array.isArray(baseList) ? baseList : [];
        const latestArr = Array.isArray(latestList) ? latestList : [];
        const localArr = Array.isArray(localList) ? localList : [];
        const baseMap = new Map(baseArr.map(item => [item.id, item]));
        const localMap = new Map(localArr.map(item => [item.id, item]));

        const result = [];
        const seenIds = new Set();
        const seenKeys = new Set();

        // 从 latest 出发：保留本页未删除的项，应用本页相对 base 修改过的项
        latestArr.forEach(item => {
            if (baseMap.has(item.id) && !localMap.has(item.id)) return; // 本页已删除
            const localItem = localMap.get(item.id);
            const baseItem = baseMap.get(item.id);
            const chosen = (localItem && (!baseItem || JSON.stringify(localItem) !== JSON.stringify(baseItem)))
                ? localItem
                : item;
            result.push(chosen);
            seenIds.add(chosen.id);
            if (dedupeKey && chosen[dedupeKey]) seenKeys.add(chosen[dedupeKey]);
        });

        // 追加本页新增的项
        localArr.forEach(item => {
            if (seenIds.has(item.id) || baseMap.has(item.id)) return;
            if (dedupeKey && item[dedupeKey] && seenKeys.has(item[dedupeKey])) return;
            result.push(item);
            seenIds.add(item.id);
            if (dedupeKey && item[dedupeKey]) seenKeys.add(item[dedupeKey]);
        });

        // 若本页进行了重排序，按本页顺序排列共有项并保留另一页新增项在末尾
        const baseOrder = baseArr.map(x => x.id).join(',');
        const localOrder = localArr.map(x => x.id).join(',');
        if (baseOrder !== localOrder) {
            const byId = new Map(result.map(x => [x.id, x]));
            const ordered = [];
            localArr.forEach(item => {
                if (byId.has(item.id)) {
                    ordered.push(byId.get(item.id));
                    byId.delete(item.id);
                }
            });
            byId.forEach(item => ordered.push(item));
            return ordered;
        }
        return result;
    }
    reconcileData(base, latest, local) {
        if (!latest) return local;
        if (!base) return local;
        const mergedSettings = { ...latest.settings };
        for (const k in local.settings) {
            if (JSON.stringify(local.settings[k]) !== JSON.stringify(base.settings[k])) {
                mergedSettings[k] = local.settings[k];
            }
        }
        const merged = this.normalizeData({
            _savedAt: Math.max(latest._savedAt || 0, local._savedAt || 0),
            _resetAt: Math.max(latest._resetAt || 0, local._resetAt || 0),
            settings: mergedSettings,
            engines: this.mergeById(base.engines, latest.engines, local.engines),
            categories: this.mergeById(base.categories, latest.categories, local.categories),
            shortcuts: this.mergeById(base.shortcuts, latest.shortcuts, local.shortcuts, 'url')
        });
        return merged || local;
    }
    reloadLatestLocal() {
        try {
            const raw = localStorage.getItem('nuetab_ult_data');
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            const localTs = (parsed && typeof parsed._savedAt === 'number') ? parsed._savedAt : 0;
            if (localTs > (this.data._savedAt || 0)) {
                const normalized = this.normalizeData(parsed);
                if (normalized) {
                    normalized._savedAt = localTs;
                    this.data = normalized;
                    this._baseSnapshot = JSON.parse(JSON.stringify(this.data));
                    this._hasLocalData = true;
                    if (!this.data.categories.some(c => c.id === this.state.catFilter)) this.state.catFilter = this.data.categories[0].id;
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }
    persistData(updateTimestamp = true, minPrevTs = 0) {
        this._hasLocalData = true;
        if (updateTimestamp || !this.data._savedAt) {
            this.data._savedAt = Math.max(Date.now(), (this.data._savedAt || 0) + 1, minPrevTs + 1);
        }
        const json = JSON.stringify(this.data);
        localStorage.setItem('nuetab_ult_data', json);
        this._baseSnapshot = JSON.parse(json);
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set({ nuetab_ult_data: json }, () => resolve());
            } else {
                resolve();
            }
        });
    }
    save(options = {}) {
        const replace = Boolean(options && options.replace);
        const candidate = JSON.parse(JSON.stringify(this.data));
        const base = replace ? null : (this._baseSnapshot ? JSON.parse(JSON.stringify(this._baseSnapshot)) : null);
        return this.withStorageLock(async () => {
            const { latest } = await this.readLatestPersisted();
            const latestTs = latest ? (latest._savedAt || 0) : 0;
            const baseTs = base ? (base._savedAt || 0) : 0;
            const latestResetAt = latest ? (latest._resetAt || 0) : 0;
            const baseResetAt = base ? (base._resetAt || 0) : 0;
            let reconciled = false;
            if (!replace && latest && latestResetAt > baseResetAt) {
                // 其它标签页已执行重置：拒绝用过期内存恢复旧配置，直接同步为重置后的最新状态
                this.data = latest;
                this._baseSnapshot = JSON.parse(JSON.stringify(this.data));
                this._hasLocalData = true;
                if (!this.data.categories.some(c => c.id === this.state.catFilter)) {
                    this.state.catFilter = this.data.categories[0].id;
                }
                this.renderLayout();
                this.applyTheme();
                return;
            }
            if (!replace && latest && latestTs > baseTs) {
                this.data = this.reconcileData(base, latest, candidate);
                reconciled = true;
            } else {
                this.data = candidate;
            }
            if (!this.data.categories.some(c => c.id === this.state.catFilter)) {
                this.state.catFilter = this.data.categories[0].id;
            }
            await this.persistData(true, latestTs);
            if (reconciled) {
                this.renderShortcuts();
                this.renderExtendedTabs();
                this.bindSearchEvents();
                this.applyTheme();
            }
        });
    }
    addIncomingShortcut(shortcut) {
        const merged = this.normalizeData({ categories: this.data.categories, shortcuts: [shortcut] });
        const newItem = merged && merged.shortcuts[0];
        if (!newItem) return null;
        if (this.data.categories.length && !this.data.categories.some(c => c.id === newItem.cat)) {
            newItem.cat = this.data.categories[0].id;
        }
        if (this.data.shortcuts.some(s => s.url === newItem.url)) return { duplicate: true, item: newItem };
        this.data.shortcuts.push(newItem);
        return { duplicate: false, item: newItem };
    }
    // 从 chrome.storage 同步数据：跨标签页串行化读取-合并-保存，持久化完成后再确认 pending 队列
    syncFromStorage() {
        if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
        return this.withStorageLock(async () => {
            try {
                let dataChanged = this.reloadLatestLocal();
                let needSave = false;
                let needBackup = false;
                const ackUrls = [];

                const { stored, pending } = await this.readLatestPersisted();
                const storedTs = stored ? (stored._savedAt || 0) : 0;

                if (stored) {
                    const localTs = this.data._savedAt || 0;
                    const shouldAdopt = (storedTs > localTs) || (!this._hasLocalData && storedTs === 0);
                    if (shouldAdopt) {
                        stored._savedAt = storedTs;
                        this.data = stored;
                        this._baseSnapshot = JSON.parse(JSON.stringify(this.data));
                        this._hasLocalData = true;
                        if (!this.data.categories.some(c => c.id === this.state.catFilter)) this.state.catFilter = this.data.categories[0].id;
                        dataChanged = true;
                        if (storedTs === 0) needSave = true;
                    } else if (this._hasLocalData && localTs > storedTs) {
                        needBackup = true;
                    } else if (this._hasLocalData && storedTs === 0 && localTs === 0) {
                        // 双方都是旧版无时间戳数据：合并备份中独有的分类、引擎和快捷方式，并补写时间戳
                        stored.categories.forEach(c => {
                            if (!this.data.categories.some(x => x.id === c.id)) {
                                this.data.categories.push(c);
                                dataChanged = true;
                            }
                        });
                        stored.engines.forEach(e => {
                            if (!this.data.engines.some(x => x.id === e.id)) {
                                this.data.engines.push(e);
                                dataChanged = true;
                            }
                        });
                        stored.shortcuts.forEach(s => {
                            const res = this.addIncomingShortcut(s);
                            if (res && !res.duplicate) dataChanged = true;
                        });
                        needSave = true;
                    }
                } else if (this._hasLocalData) {
                    needSave = true;
                }

                if (pending.length) {
                    pending.forEach(item => {
                        if (!item || !item.url) return;
                        const res = this.addIncomingShortcut(item);
                        if (res) {
                            ackUrls.push(res.item.url);
                            if (!res.duplicate) {
                                dataChanged = true;
                                needSave = true;
                            }
                        }
                    });
                }

                if (needSave) {
                    await this.persistData(true, storedTs);
                } else if (needBackup) {
                    await this.persistData(false, storedTs);
                }

                if (ackUrls.length && chrome.runtime && chrome.runtime.sendMessage) {
                    const p = chrome.runtime.sendMessage({ action: 'ackPendingShortcuts', urls: ackUrls });
                    if (p && p.catch) p.catch(() => {});
                }

                if (dataChanged) {
                    this.renderLayout();
                    this.applyTheme();
                }
            } catch (e) { console.error('sync storage failed:', e); }
        });
    }

    getIconUrl(pageUrl) {
        if(!pageUrl || pageUrl.startsWith('ext://')) return null;
        try {
            const domain = new URL(pageUrl).hostname;
            const pattern = this.data.settings.iconSource || DEFAULT_DATA.settings.iconSource;
            return pattern.replace('{domain}', domain);
        } catch(e) { return null; }
    }

    renderLayout() {
        const root = document.getElementById('layout-root');
        root.innerHTML = '';
        const order = this.data.settings.layoutOrder || DEFAULT_DATA.settings.layoutOrder;
        
        order.forEach(widgetId => {
            const div = document.createElement('div');
            div.className = 'widget-block'; div.id = widgetId;
            div.draggable = document.body.classList.contains('layout-editing');

            if(widgetId === 'widget-header') {
                const align = this.data.settings.headerAlign;
                const weatherStyle = this.data.settings.showWeather ? '' : 'display:none;';
                div.innerHTML = `
                    <header class="header-content align-${align}">
                        <div class="time-widget" id="clock">00:00</div>
                        <div style="display:flex; flex-direction:column; align-items:${align === 'split' ? 'flex-end' : 'inherit'}">
                            <div class="date-widget" id="date">Loading...</div>
                            <div class="weather-widget" id="weather" style="${weatherStyle}"><span>定位中...</span></div>
                        </div>
                    </header>`;
                const w = div.querySelector('#weather'); if(w) w.onclick = () => this.openSettingsTab('tab-general');

            } else if(widgetId === 'widget-search') {
                div.innerHTML = `
                    <div class="search-wrapper">
                        <div class="search-container">
                            <div class="engine-select" id="engine-select-btn">
                                <img id="curr-engine-icon" src="" onerror="this.style.display='none'">
                                <div class="engine-dropdown" id="engine-drop"></div>
                            </div>
                            <input type="text" class="search-input" id="search-input" placeholder="搜索..." autocomplete="off">
                        </div>
                        <div class="suggestions-box" id="suggestions-box"></div>
                    </div>`;
            } else if(widgetId === 'widget-grid') {
                div.innerHTML = `<div class="shortcut-grid" id="main-grid"></div>`;
            }
            div.addEventListener('dragstart', (e) => {
                if(!document.body.classList.contains('layout-editing')) { e.preventDefault(); return; }
                this.state.widgetDragSrc = div; e.dataTransfer.effectAllowed = 'move';
            });
            div.addEventListener('dragover', (e) => {
                if(!document.body.classList.contains('layout-editing')) return;
                e.preventDefault();
                if(this.state.widgetDragSrc && this.state.widgetDragSrc !== div) {
                    const mid = div.getBoundingClientRect().top + div.offsetHeight/2;
                    if(e.clientY > mid) root.insertBefore(this.state.widgetDragSrc, div.nextSibling);
                    else root.insertBefore(this.state.widgetDragSrc, div);
                }
            });
            div.addEventListener('dragend', () => {
                this.data.settings.layoutOrder = Array.from(root.children).map(el=>el.id);
                this.save();
            });
            root.appendChild(div);
        });
        this.bindSearchEvents(); this.updateClockDate(); 
        if(this.data.settings.showWeather) this.getWeather(); 
        this.renderShortcuts();
    }

    renderShortcuts() {
        const grid = document.getElementById('main-grid'); if(!grid) return;
        grid.innerHTML = '';
        const frag = document.createDocumentFragment();
        this.data.shortcuts.filter(i => i.loc === 'main' || i.loc === 'both').forEach(item => {
            const el = document.createElement('div');
            el.className = 'shortcut-item'; el.draggable = true; el.dataset.id = item.id;
            let iconHtml = '';
            if (item.icon && item.icon.startsWith('<svg')) {
                const svgContent = sanitizeSvg(item.icon);
                iconHtml = `<div class="icon-box">${svgContent}</div>`;
            } else {
                const letter = item.name ? item.name[0].toUpperCase() : '?';
                iconHtml = `<div class="icon-box"><div class="icon-letter">${escapeHtml(letter)}</div><img alt="" /></div>`;
            }
            el.innerHTML = `${iconHtml}<div class="item-title">${escapeHtml(item.name)}</div>`;
            const svgEl = el.querySelector('svg');
            if(svgEl) {
                const size = item.svgSize || 60; 
                svgEl.style.width = size + '%'; svgEl.style.height = size + '%';
                if (item.iconColor) { svgEl.style.fill = item.iconColor; svgEl.style.stroke = item.iconColor; }
            }
            if(!item.icon || !item.icon.startsWith('<svg')) {
                const img = el.querySelector('img'); const letter = el.querySelector('.icon-letter');
                if(item.icon) assetManager.loadImg(img, item.icon, letter);
                else {
                    const autoUrl = this.getIconUrl(item.url);
                    if(autoUrl) assetManager.loadImg(img, autoUrl, letter);
                    else if(letter) letter.style.display = 'flex';
                }
            }
            // Drag Start: Show Trash
            el.addEventListener('dragstart', (e) => { 
                e.stopPropagation(); 
                this.state.dragSrc = el; 
                this.state.dragType = 'item'; 
                el.classList.add('dragging'); 
                document.getElementById('trash-zone').classList.add('active');
            });
            // Drag End: Hide Trash
            el.addEventListener('dragend', (e) => { 
                e.stopPropagation(); 
                el.classList.remove('dragging'); 
                document.getElementById('trash-zone').classList.remove('active');
            });
            el.addEventListener('dragover', e => e.preventDefault());
            el.addEventListener('drop', e => {
                e.stopPropagation();
                if(this.state.dragType !== 'item') return;
                const target = e.target.closest('.shortcut-item');
                if(target && target !== this.state.dragSrc) this.reorder(this.state.dragSrc.dataset.id, target.dataset.id);
            });
            el.onclick = () => this.handleShortcutClick(item);
            el.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); this.openEditModal(item.id); };
            frag.appendChild(el);
        });
        grid.appendChild(frag);
        this.renderExtendedTabs(); this.renderExtendedList();
    }
    handleShortcutClick(item) {
        if(item.url === 'ext://history') this.openSidebar('history');
        else if(item.url === 'ext://bookmarks') this.openSidebar('bookmarks');
        else this.openLink(item.url);
    }
    renderExtendedTabs() {
        const tabs = document.getElementById('category-tabs'); if(!tabs) return; tabs.innerHTML = '';
        const allBtn = document.createElement('div');
        allBtn.className = `cat-btn ${this.state.catFilter === 'all' ? 'active' : ''}`;
        allBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z"/></svg> <span>全部</span>`;
        allBtn.onclick = () => { this.state.catFilter = 'all'; this.renderExtendedTabs(); this.renderExtendedList(); };
        tabs.appendChild(allBtn);

        this.data.categories.forEach((cat, idx) => {
            const btn = document.createElement('div');
            btn.className = `cat-btn ${this.state.catFilter === cat.id ? 'active' : ''}`;
            btn.draggable = true;
            let iconHtml = cat.icon.startsWith('<svg') ? sanitizeSvg(cat.icon) : `<img src="${escapeHtml(cat.icon || '')}" onerror="this.style.display='none'">`;
            btn.innerHTML = `${iconHtml} <span>${escapeHtml(cat.name)}</span>`;
            btn.onclick = () => { this.state.catFilter = cat.id; this.renderExtendedTabs(); this.renderExtendedList(); };
            btn.oncontextmenu = (e) => { e.preventDefault(); this.openCatEdit(cat.id); };
            btn.addEventListener('dragstart', (e) => { e.stopPropagation(); this.state.dragType = 'cat'; this.state.dragSrc = idx; });
            btn.addEventListener('dragover', (e) => { e.preventDefault(); btn.classList.add('drag-over'); });
            btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
            btn.addEventListener('drop', (e) => {
                e.stopPropagation(); e.preventDefault();
                btn.classList.remove('drag-over');
                if (this.state.dragType === 'cat') {
                    const fromIdx = this.state.dragSrc; const toIdx = idx;
                    if (fromIdx !== toIdx) {
                        const [moved] = this.data.categories.splice(fromIdx, 1);
                        this.data.categories.splice(toIdx, 0, moved);
                        this.save(); this.renderExtendedTabs();
                        if (this.state.catFilter !== 'all') this.renderExtendedList();
                    }
                } else if (this.state.dragType === 'item') {
                    const itemEl = this.state.dragSrc;
                    if(itemEl && itemEl.dataset.id) this.moveItemToCategory(itemEl.dataset.id, cat.id);
                }
            });
            tabs.appendChild(btn);
        });
    }
    moveItemToCategory(itemId, catId) {
        const item = this.data.shortcuts.find(i => i.id === itemId);
        if (item) {
            item.cat = catId;
            if (item.loc === 'main') item.loc = 'both'; 
            this.save(); this.renderShortcuts();
        }
    }
    renderExtendedList() {
        const container = document.getElementById('extended-list'); if(!container) return; container.innerHTML = '';
        if (this.state.catFilter === 'all') {
            this.data.categories.forEach(cat => {
                const items = this.data.shortcuts.filter(i => (i.loc === 'extended' || i.loc === 'both') && i.cat === cat.id);
                if (items.length > 0) {
                    const title = document.createElement('div'); title.className = 'drawer-section-title'; title.innerText = cat.name; container.appendChild(title);
                    const grid = document.createElement('div'); grid.className = 'ext-grid';
                    this.appendItemsToGrid(grid, items); container.appendChild(grid);
                }
            });
        } else {
            const grid = document.createElement('div'); grid.className = 'ext-grid';
            const items = this.data.shortcuts.filter(i => (i.loc === 'extended' || i.loc === 'both') && i.cat === this.state.catFilter);
            this.appendItemsToGrid(grid, items); container.appendChild(grid);
        }
    }
    appendItemsToGrid(gridEl, items) {
        const frag = document.createDocumentFragment();
        items.forEach(item => {
            const a = document.createElement('a'); a.className = 'mini-card'; a.draggable = true;
            a.dataset.id = item.id;
            a.onclick = () => this.handleShortcutClick(item);
            let iconHtml = `<img alt="" style="display:none">`;
            if(item.icon && item.icon.startsWith('<svg')) {
                iconHtml = sanitizeSvg(item.icon);
            }
            a.innerHTML = `${iconHtml} <span>${escapeHtml(item.name)}</span>`;
            if (item.icon && item.icon.startsWith('<svg') && item.iconColor) {
                const svgEl = a.querySelector('svg');
                if (svgEl) svgEl.style.fill = item.iconColor;
            }
            if(!item.icon || !item.icon.startsWith('<svg')) {
                const img = a.querySelector('img'); const url = item.icon || this.getIconUrl(item.url);
                if(url) assetManager.loadImg(img, url);
            }
            a.oncontextmenu = e => { e.preventDefault(); this.openEditModal(item.id); };
            // Drag Start: Show Trash
            a.addEventListener('dragstart', (e) => { 
                e.stopPropagation(); 
                this.state.dragSrc = a; 
                this.state.dragType = 'item'; 
                a.classList.add('dragging'); 
                document.getElementById('trash-zone').classList.add('active');
            });
            // Drag End: Hide Trash
            a.addEventListener('dragend', (e) => { 
                e.stopPropagation(); 
                a.classList.remove('dragging'); 
                document.getElementById('trash-zone').classList.remove('active');
            });
            frag.appendChild(a);
        });
        gridEl.appendChild(frag);
    }
    handleTrashDrop(e) {
        e.preventDefault();
        const el = this.state.dragSrc;
        if(el && el.dataset.id && this.state.dragType === 'item') {
            if(confirm('确定删除此快捷方式吗？')) {
                const id = el.dataset.id;
                const idx = this.data.shortcuts.findIndex(s => s.id === id);
                if(idx > -1) {
                    this.data.shortcuts.splice(idx, 1);
                    this.save();
                    this.renderShortcuts();
                    this.renderExtendedList(); // Update list if deleted from there
                }
            }
        }
        document.getElementById('trash-zone').classList.remove('active');
        document.getElementById('trash-zone').classList.remove('hover');
    }
    openSidebar(mode) {
        document.getElementById('right-sidebar').classList.add('open');
        document.getElementById('sidebar-overlay').classList.add('active');
        this.state.sidebarOpen = true;
        this.renderSidebarNav(mode);
    }
    closeSidebar() {
        document.getElementById('right-sidebar').classList.remove('open');
        document.getElementById('sidebar-overlay').classList.remove('active');
        document.getElementById('sidebar-ctx-menu').classList.remove('active');
        this.state.sidebarOpen = false;
    }
    renderSidebarNav(activeMode) {
        const navList = document.getElementById('sidebar-nav-list'); navList.innerHTML = '';
        const createNavItem = (text, iconSvg, mode) => {
            const div = document.createElement('div');
            div.className = `nav-item ${activeMode === mode ? 'active' : ''}`;
            div.innerHTML = `${iconSvg} ${text}`;
            div.onclick = () => { this.renderSidebarNav(mode); if(mode==='history') this.loadHistoryContent(); else if(mode==='bookmarks') this.loadBookmarksContent('0'); };
            return div;
        };
        const histIcon = `<svg viewBox="0 0 24 24"><path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>`;
        const bmIcon = `<svg viewBox="0 0 24 24"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>`;
        navList.appendChild(createNavItem('历史记录', histIcon, 'history'));
        navList.appendChild(createNavItem('收藏夹', bmIcon, 'bookmarks'));
        if(chrome && chrome.bookmarks) {
            chrome.bookmarks.getSubTree('0', (nodes) => {
                const root = nodes[0];
                const renderFolders = (node, depth) => {
                    node.children.forEach(child => {
                        if(!child.url) { 
                            const div = document.createElement('div');
                            div.className = 'nav-item'; div.style.paddingLeft = (20 + depth * 15) + 'px';
                            div.innerHTML = `<svg viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg> ${escapeHtml(child.title)}`;
                            div.onclick = () => { document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active')); div.classList.add('active'); this.loadBookmarksContent(child.id); };
                            navList.appendChild(div);
                        }
                    });
                };
                root.children.forEach(c => renderFolders(c, 0));
            });
        }
        if(activeMode === 'history') this.loadHistoryContent();
        if(activeMode === 'bookmarks') this.loadBookmarksContent('0');
    }

    openSidebarCtx(e, data) {
        e.preventDefault(); e.stopPropagation();
        this.state.ctxData = data;
        const menu = document.getElementById('sidebar-ctx-menu');
        let x = e.clientX, y = e.clientY;
        if(x + 160 > window.innerWidth) x = window.innerWidth - 170;
        if(y + 120 > window.innerHeight) y = window.innerHeight - 130;
        menu.style.left = x + 'px'; menu.style.top = y + 'px';
        menu.classList.add('active');
    }
    handleCtxAdd(targetLoc) {
        const data = this.state.ctxData;
        if(!data || !data.url) return;
        const newItem = {
            id: 's' + uid(),
            name: data.title,
            url: data.url,
            loc: targetLoc, 
            cat: (this.state.catFilter === 'all' ? this.data.categories[0]?.id : this.state.catFilter), 
            svgSize: 60
        };
        this.data.shortcuts.push(newItem);
        this.save();
        if(targetLoc === 'main' || targetLoc === 'both') this.renderShortcuts();
        if(targetLoc === 'extended' || targetLoc === 'both') this.renderExtendedList();
        document.getElementById('sidebar-ctx-menu').classList.remove('active');
    }
    handleCtxDel() {
        const data = this.state.ctxData;
        if(!data) return;
        if(data.type === 'history') {
            if(chrome && chrome.history) chrome.history.deleteUrl({url: data.url}, () => this.loadHistoryContent());
        } else if(data.type === 'bookmark') {
            if(chrome && chrome.bookmarks) chrome.bookmarks.remove(data.id, () => this.loadBookmarksContent(data.parentId || '0'));
        }
        document.getElementById('sidebar-ctx-menu').classList.remove('active');
    }

    loadHistoryContent() {
        document.getElementById('sidebar-content-title').innerText = '最近访问';
        document.getElementById('sidebar-crumb').style.display = 'none';
        const list = document.getElementById('sidebar-content-list'); list.innerHTML = 'Loading...';
        if(chrome && chrome.history) {
            chrome.history.search({text: '', maxResults: 100}, (results) => {
                list.innerHTML = '';
                results.forEach(h => {
                    const row = document.createElement('div'); row.className = 'list-item-row'; 
                    row.onclick = () => this.openLink(h.url);
                    row.oncontextmenu = (e) => this.openSidebarCtx(e, { type: 'history', url: h.url, title: h.title });
                    const time = new Date(h.lastVisitTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
                    let hostname = '';
                    try { hostname = new URL(h.url).hostname; } catch(e) { hostname = h.url; }
                    row.innerHTML = `<div class="list-item-icon"><img alt="" /></div><div class="list-item-content"><div class="list-item-title">${escapeHtml(h.title || h.url)}</div><div class="list-item-meta">${escapeHtml(hostname)} • ${time}</div></div>`;
                    const icon = this.getIconUrl(h.url);
                    if(icon) assetManager.loadImg(row.querySelector('img'), icon);
                    list.appendChild(row);
                });
            });
        }
    }
    loadBookmarksContent(folderId) {
        document.getElementById('sidebar-content-title').innerText = '收藏夹';
        const list = document.getElementById('sidebar-content-list');
        const crumb = document.getElementById('sidebar-crumb'); crumb.style.display = 'flex'; list.innerHTML = 'Loading...';
        if(chrome && chrome.bookmarks) {
            chrome.bookmarks.getSubTree(folderId, (nodes) => {
                const node = nodes[0];
                this.updateBreadcrumb(node);
                list.innerHTML = '';
                if(node.children.length === 0) list.innerHTML = '<div style="padding:20px;color:var(--theme-subtext);text-align:center">空文件夹</div>';
                node.children.forEach(bm => {
                    const row = document.createElement('div'); row.className = 'list-item-row';
                    if(bm.url) {
                        row.innerHTML = `<div class="list-item-icon"><img alt=""></div><div class="list-item-content"><div class="list-item-title">${escapeHtml(bm.title)}</div><div class="list-item-meta">${escapeHtml(bm.url)}</div></div>`;
                        const icon = this.getIconUrl(bm.url);
                        if(icon) assetManager.loadImg(row.querySelector('img'), icon);
                        row.onclick = () => this.openLink(bm.url);
                        row.oncontextmenu = (e) => this.openSidebarCtx(e, { type: 'bookmark', id: bm.id, url: bm.url, title: bm.title, parentId: folderId });
                    } else {
                        row.innerHTML = `<div class="list-item-icon"><svg viewBox="0 0 24 24" style="fill:#ffd700"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg></div><div class="list-item-content"><div class="list-item-title">${escapeHtml(bm.title)}</div><div class="list-item-meta">文件夹</div></div>`;
                        row.onclick = () => this.loadBookmarksContent(bm.id);
                        row.oncontextmenu = (e) => e.preventDefault(); 
                    }
                    list.appendChild(row);
                });
            });
        }
    }
    updateBreadcrumb(node) {
        const crumb = document.getElementById('sidebar-crumb'); crumb.innerHTML = '';
        if(node.parentId) {
             const backBtn = document.createElement('span'); backBtn.className = 'crumb-item'; 
             backBtn.innerText = '⬅ 返回'; backBtn.onclick = () => this.loadBookmarksContent(node.parentId);
             crumb.appendChild(backBtn);
             const sep = document.createElement('span'); sep.innerText = ' | '; sep.style.opacity='0.5'; crumb.appendChild(sep);
        }
        const curr = document.createElement('span'); curr.innerText = node.title || '根目录'; crumb.appendChild(curr);
    }
    openLink(url) { window.open(url, this.data.settings.linkTarget || '_self'); }

    openSettingsTab(tabId) {
        document.getElementById('modal-settings').classList.add('active');
        this.renderEngineList(); assetManager.updateStat();
        document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
        document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
        const menuId = {'tab-general': 'menu-gen', 'tab-layout': 'menu-lay', 'tab-style': 'menu-sty', 'tab-engines': 'menu-eng', 'tab-data': 'menu-dat', 'tab-about': 'menu-abo'}[tabId];
        if(menuId) document.getElementById(menuId).classList.add('active');
        const tab = document.getElementById(tabId);
        if(tab) { tab.classList.add('active'); document.getElementById('settings-title').innerText = tab.dataset.title; }
    }
    applyTheme() {
        const s = this.data.settings; const r = document.documentElement;
        let tBg, tText, tSub, tBord, tInp, tShadow, tBlur, tHover;
        if (s.searchStyle === 'light') {
            tBg = 'rgba(255, 255, 255, 0.9)'; tText = '#000000'; tSub = '#666666'; tBord = 'rgba(0, 0, 0, 0.1)'; tInp = 'rgba(0, 0, 0, 0.05)'; tHover = 'rgba(0, 0, 0, 0.08)'; tShadow = '0 10px 40px rgba(0,0,0,0.1)'; tBlur = 'blur(0px)';
        } else if (s.searchStyle === 'glass') {
            tBg = 'rgba(30, 30, 30, 0.3)'; tText = '#ffffff'; tSub = 'rgba(255,255,255,0.7)'; tBord = 'rgba(255, 255, 255, 0.1)'; tInp = 'rgba(255, 255, 255, 0.05)'; tHover = 'rgba(255, 255, 255, 0.15)'; tShadow = '0 10px 40px rgba(0,0,0,0.3)'; tBlur = 'blur(20px)';
        } else { 
            tBg = 'rgba(22, 22, 22, 0.95)'; tText = '#ffffff'; tSub = '#aaaaaa'; tBord = 'rgba(255, 255, 255, 0.08)'; tInp = 'rgba(255, 255, 255, 0.04)'; tHover = 'rgba(255, 255, 255, 0.08)'; tShadow = '0 10px 50px rgba(0,0,0,0.5)'; tBlur = 'blur(0px)';
        }
        r.style.setProperty('--theme-bg', tBg); r.style.setProperty('--theme-text', tText); r.style.setProperty('--theme-subtext', tSub); r.style.setProperty('--theme-border', tBord); r.style.setProperty('--theme-input-bg', tInp); r.style.setProperty('--theme-hover', tHover); r.style.setProperty('--theme-shadow', tShadow); r.style.setProperty('--theme-backdrop', tBlur);

        r.style.setProperty('--grid-cols', s.gridCols); r.style.setProperty('--icon-opacity', s.iconOpacity / 100); r.style.setProperty('--bg-blur', s.bgBlur + 'px'); r.style.setProperty('--widget-gap', s.widgetGap + 'vh'); r.style.setProperty('--grid-padding', s.gridPadding + 'px'); r.style.setProperty('--page-pad-h', s.pagePadH + 'vw'); r.style.setProperty('--time-color', s.timeColor); r.style.setProperty('--date-color', s.dateColor); r.style.setProperty('--weather-color', s.weatherColor); r.style.setProperty('--search-radius', s.searchRadius + 'px'); r.style.setProperty('--icon-radius', s.iconRadius + 'px');

        ['bg-type','bg-fit','nav-mode','header-align','search-style','link-target','icon-source-pattern'].forEach(k => {
             const el = document.getElementById(k); 
             let key = k.replace(/-(\w)/g, (a,b)=>b.toUpperCase());
             if(k==='icon-source-pattern') key='iconSource';
             if(el) el.value = s[key] || '';
        });
        const sugToggle = document.getElementById('search-sug'); if(sugToggle) sugToggle.checked = s.searchSuggestions;
        const weatherToggle = document.getElementById('weather-show-toggle'); if(weatherToggle) weatherToggle.checked = s.showWeather !== false;

        const colorMap = {'col-time': 'timeColor', 'col-date': 'dateColor', 'col-weather': 'weatherColor'};
        Object.entries(colorMap).forEach(([id, prop]) => { const el = document.getElementById(id); if(el) el.value = s[prop] || ''; });
        const bg = document.getElementById('bg-layer'); const vid = document.getElementById('video-bg');
        if(bg && vid) {
            vid.style.display = 'none'; bg.style.backgroundImage = 'none'; bg.style.background = '#050505'; bg.style.backgroundSize = s.bgFit === 'repeat' ? 'auto' : s.bgFit;
            if(s.bgType === 'color') bg.style.background = s.bgValue || '#111';
            else if(s.bgType === 'image' && s.bgValue) bg.style.backgroundImage = `url("${s.bgValue.replace(/"/g, '\\"')}")`;
            else if(s.bgType === 'bing') bg.style.backgroundImage = `url('https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN')`;
            else if(s.bgType === 'video' && s.bgValue) { vid.src = s.bgValue; vid.style.display = 'block'; }
        }
    }
    updateSetting(k, v) { this.data.settings[k] = v; this.save(); if(k==='headerAlign' || k==='showWeather') this.renderLayout(); else this.applyTheme(); }
    updateClockDate() { const d = new Date(); const t = document.getElementById('clock'); const dt = document.getElementById('date'); if(t) t.innerText = d.toLocaleTimeString('zh-CN', {hour:'2-digit',minute:'2-digit'}); if(dt) dt.innerText = d.toLocaleDateString('zh-CN', {month:'long',day:'numeric',weekday:'long'}); }
    
    setupEvents() {
        document.getElementById('bottom-trigger').onclick = () => document.getElementById('drawer-extended').classList.add('open');
        document.getElementById('close-drawer-ext').onclick = () => document.getElementById('drawer-extended').classList.remove('open');
        document.getElementById('btn-add').onclick = () => this.openEditModal(null);
        document.getElementById('btn-settings').onclick = () => this.openSettingsTab('tab-general');
        const closeModals = (e) => {
            if(e.target.classList.contains('modal')) e.target.classList.remove('active');
            if(e.target.id === 'sidebar-overlay') this.closeSidebar();
            if(!e.target.closest('.ctx-menu') && !e.target.closest('.list-item-row')) document.getElementById('sidebar-ctx-menu').classList.remove('active');
            if(!e.target.closest('.engine-select')) document.getElementById('engine-drop')?.classList.remove('show');
            if(!e.target.closest('.search-container')) document.getElementById('suggestions-box')?.classList.remove('active');
        };
        window.addEventListener('click', closeModals);
        document.getElementById('close-settings').onclick = () => document.getElementById('modal-settings').classList.remove('active');
        document.getElementById('close-sidebar').onclick = () => this.closeSidebar();
        document.querySelectorAll('.sidebar-item').forEach(item => { item.onclick = () => { const tabId = item.dataset.tab; this.openSettingsTab(tabId); }; });

        const bind = (id, prop) => { const el = document.getElementById(id); if(el) el.onchange = (e) => this.updateSetting(prop, e.target.value); };
        const bindInput = (id, prop) => {
            const el = document.getElementById(id);
            if (el) {
                let timer = null;
                el.oninput = (e) => {
                    const v = e.target.value;
                    clearTimeout(timer);
                    timer = setTimeout(() => this.updateSetting(prop, v), 150);
                };
            }
        };
        
        bind('link-target', 'linkTarget'); bind('nav-mode', 'navMode'); bind('header-align', 'headerAlign');
        bind('bg-type', 'bgType'); bind('bg-fit', 'bgFit'); bindInput('bg-blur', 'bgBlur');
        bindInput('page-pad-h', 'pagePadH'); bindInput('widget-gap', 'widgetGap'); bindInput('grid-padding', 'gridPadding'); bindInput('grid-cols', 'gridCols');
        bind('search-style', 'searchStyle'); bindInput('search-radius', 'searchRadius'); bindInput('icon-radius', 'iconRadius'); bindInput('icon-opacity', 'iconOpacity');
        bind('icon-source-pattern', 'iconSource');

        const sugCheck = document.getElementById('search-sug'); if(sugCheck) sugCheck.onchange = (e) => this.updateSetting('searchSuggestions', e.target.checked);
        const wthCheck = document.getElementById('weather-show-toggle'); if(wthCheck) wthCheck.onchange = (e) => this.updateSetting('showWeather', e.target.checked);

        const bindColor = (txtId, pickId, prop) => {
            const txt = document.getElementById(txtId); const pick = document.getElementById(pickId);
            if(txt) txt.onchange = (e) => this.updateSetting(prop, e.target.value);
            if(pick) pick.onchange = (e) => { if(txt) txt.value = e.target.value; this.updateSetting(prop, e.target.value); };
        };
        bindColor('col-time', 'picker-time', 'timeColor'); bindColor('col-date', 'picker-date', 'dateColor'); bindColor('col-weather', 'picker-weather', 'weatherColor');

        const layoutTog = document.getElementById('layout-edit-toggle'); if(layoutTog) layoutTog.onchange = (e) => this.toggleLayoutEdit(e.target.checked);
        const cityBtn = document.getElementById('btn-search-city'); if(cityBtn) cityBtn.onclick = () => this.searchCity();
        const catsBtn = document.getElementById('btn-manage-cats'); if(catsBtn) catsBtn.onclick = () => { document.getElementById('modal-cats').classList.add('active'); this.renderCatList(); };
        const bgVal = document.getElementById('bg-value'); if(bgVal) bgVal.onchange = (e) => this.updateSetting('bgValue', e.target.value);
        
        const handleUpload = (fileId, textId, isBg) => {
            const file = document.getElementById(fileId).files[0]; if(!file) return;
            const r = new FileReader();
            r.onload = (e) => {
                document.getElementById(textId).value = e.target.result;
                if(isBg) { this.data.settings.bgValue = e.target.result; this.save(); this.applyTheme(); }
            };
            r.readAsDataURL(file);
        };
        const upBg = document.getElementById('btn-upload-bg'); if(upBg) upBg.onclick = () => document.getElementById('bg-file').click();
        const bgF = document.getElementById('bg-file'); if(bgF) bgF.onchange = () => handleUpload('bg-file', 'bg-value', true);
        const upIc = document.getElementById('btn-upload-icon'); if(upIc) upIc.onclick = () => document.getElementById('icon-file').click();
        const icF = document.getElementById('icon-file'); if(icF) icF.onchange = () => handleUpload('icon-file', 'item-icon', false);
        const upEngIc = document.getElementById('btn-upload-eng-icon'); if(upEngIc) upEngIc.onclick = () => document.getElementById('eng-file').click();
        const engF = document.getElementById('eng-file'); if(engF) engF.onchange = () => handleUpload('eng-file', 'eng-icon', false);
        const upCatIc = document.getElementById('btn-upload-cat-icon'); if(upCatIc) upCatIc.onclick = () => document.getElementById('cat-file').click();
        const catF = document.getElementById('cat-file'); if(catF) catF.onchange = () => handleUpload('cat-file', 'cat-edit-icon', false);

        document.getElementById('btn-close-shortcut').onclick = () => document.getElementById('modal-shortcut').classList.remove('active');
        document.getElementById('btn-save-shortcut').onclick = () => this.saveShortcut();
        document.getElementById('picker-svg-color').onchange = (e) => document.getElementById('item-svg-color').value = e.target.value;
        document.getElementById('btn-add-engine').onclick = () => this.openEngineEdit(null);
        document.getElementById('btn-close-engine').onclick = () => document.getElementById('modal-engine').classList.remove('active');
        document.getElementById('btn-save-engine').onclick = () => this.saveEngine();
        document.getElementById('btn-clear-cache').onclick = () => assetManager.clear();
        document.getElementById('btn-reset').onclick = () => {
            if (!confirm('重置?')) return;
            this.withStorageLock(async () => {
                const { latest } = await this.readLatestPersisted();
                const latestTs = latest ? (latest._savedAt || 0) : 0;
                const resetTs = Math.max(Date.now(), latestTs + 1);
                const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
                fresh._savedAt = resetTs;
                fresh._resetAt = resetTs;
                this.data = fresh;
                await this.persistData(false, latestTs);
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    await new Promise((resolve) => chrome.storage.local.remove(['nuetab_pending_shortcuts'], resolve));
                }
                location.reload();
            });
        };
        document.getElementById('btn-export').onclick = () => { const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(this.data)],{type:'application/json'})); a.download='backup.json'; a.click(); };
        document.getElementById('btn-import').onclick = () => document.getElementById('import-file').click();
        document.getElementById('import-file').onchange = (e) => {
            const file = e.target.files[0]; if(!file) return;
            const reader = new FileReader();
            reader.onload = async (ev) => {
                try {
                    const imported = JSON.parse(ev.target.result);
                    if (!imported || typeof imported !== 'object' || Array.isArray(imported) || !Array.isArray(imported.shortcuts) || !imported.settings || typeof imported.settings !== 'object' || Array.isArray(imported.settings)) {
                        alert('无效的配置文件'); return;
                    }
                    const data = this.normalizeData(imported);
                    if (!data) { alert('无效的配置文件'); return; }
                    this.data = data;
                    await this.save({ replace: true });
                    location.reload();
                } catch(err) { alert('配置文件解析失败'); }
            };
            reader.readAsText(file);
            e.target.value = '';
        };

        this.bindSearchInput();

        window.addEventListener('storage', (e) => {
            if (e.key !== 'nuetab_ult_data') return;
            this.withStorageLock(async () => {
                if (!e.newValue) {
                    this.data = JSON.parse(JSON.stringify(DEFAULT_DATA));
                    this._baseSnapshot = JSON.parse(JSON.stringify(this.data));
                    this._hasLocalData = false;
                    this.state.catFilter = this.data.categories[0]?.id || 'all';
                    this.renderLayout();
                    this.applyTheme();
                    return;
                }
                if (this.reloadLatestLocal()) {
                    this.renderLayout();
                    this.applyTheme();
                }
            });
        });

        window.addEventListener('wheel', e => {
            if(this.data.settings.navMode !== 'scroll') return;
            if(document.querySelector('.modal.active') || this.state.sidebarOpen) return;
            const ext = document.getElementById('drawer-extended');
            if(!ext.classList.contains('open') && e.deltaY > 50) ext.classList.add('open');
            else if(ext.classList.contains('open') && e.deltaY < -50 && document.querySelector('.drawer-body').scrollTop === 0) ext.classList.remove('open');
        });
        
        document.getElementById('ctx-add-home').onclick = () => this.handleCtxAdd('main');
        document.getElementById('ctx-add-lib').onclick = () => this.handleCtxAdd('extended');
        document.getElementById('ctx-delete').onclick = () => this.handleCtxDel();

        const trash = document.getElementById('trash-zone');
        trash.addEventListener('dragover', e => { e.preventDefault(); trash.classList.add('hover'); });
        trash.addEventListener('dragleave', () => trash.classList.remove('hover')); // Fixed semicolon issue
        trash.addEventListener('drop', e => this.handleTrashDrop(e));

        this.startClock();
    }
    
    bindSearchEvents() {
        const btn = document.getElementById('engine-select-btn');
        if(btn) {
            btn.onclick = (e) => { e.stopPropagation(); document.getElementById('suggestions-box')?.classList.remove('active'); document.getElementById('engine-drop').classList.toggle('show'); };
            btn.oncontextmenu = (e) => { e.preventDefault(); this.openEngineEdit(this.data.settings.currEngine); };
        }
        this.bindSearchInput();
        this.updateEngineIcon(); this.renderEngineDrop();
    }
    bindSearchInput() {
        const inp = document.getElementById('search-input');
        if (!inp || inp.dataset.searchBound) return;
        inp.dataset.searchBound = '1';
        let timer;
        let reqSeq = 0;
        inp.addEventListener('input', () => {
            clearTimeout(timer);
            reqSeq++;
            if (!this.data.settings.searchSuggestions) {
                this.sugg({ s: [] });
                return;
            }
            const val = inp.value;
            if (!val) {
                this.sugg({ s: [] });
                return;
            }
            const seq = reqSeq;
            timer = setTimeout(() => {
                const curr = this.data.engines.find(x => x.id === this.data.settings.currEngine);
                const engineId = curr ? curr.id : (this.data.engines[0]?.id || 'baidu');
                const isStale = () => {
                    const latest = this.data.engines.find(x => x.id === this.data.settings.currEngine);
                    const latestEngineId = latest ? latest.id : (this.data.engines[0]?.id || 'baidu');
                    return seq !== reqSeq || inp.value !== val || latestEngineId !== engineId || !this.data.settings.searchSuggestions;
                };
                this.fetchSuggestions(engineId, val)
                    .then(list => {
                        if (isStale()) return;
                        this.sugg({ s: Array.isArray(list) ? list : [] });
                    })
                    .catch(() => {
                        if (isStale()) return;
                        this.sugg({ s: [] });
                    });
            }, 200);
        });
        inp.addEventListener('keydown', e => {
            const box = document.getElementById('suggestions-box');
            const items = box ? box.querySelectorAll('.suggestion-item') : [];
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!items.length) return;
                if (this.state.suggIndex === -1) this.state._origInput = inp.value;
                this.state.suggIndex = Math.min(this.state.suggIndex + 1, items.length - 1);
                this.highlightSugg(items);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!items.length) return;
                this.state.suggIndex = Math.max(this.state.suggIndex - 1, -1);
                this.highlightSugg(items);
            } else if (e.key === 'Enter') {
                if (this.state.suggIndex >= 0 && items[this.state.suggIndex]) {
                    items[this.state.suggIndex].click();
                } else {
                    const eng = this.data.engines.find(x => x.id === this.data.settings.currEngine) || this.data.engines[0];
                    if (eng) window.open(eng.url.replace('%s', encodeURIComponent(inp.value)), this.data.settings.linkTarget || '_self');
                }
                box?.classList.remove('active');
                this.state.suggIndex = -1;
            } else if (e.key === 'Escape') {
                box?.classList.remove('active');
                this.state.suggIndex = -1;
            }
        });
    }
    updateEngineIcon() {
        const eng = this.data.engines.find(e => e.id === this.data.settings.currEngine) || this.data.engines[0];
        const icon = document.getElementById('curr-engine-icon');
        if(icon) { icon.style.display='block'; let iconUrl = eng.icon; if(!iconUrl) iconUrl = this.getIconUrl(eng.url.split('?')[0]); if(iconUrl) assetManager.loadImg(icon, iconUrl); }
    }
    renderEngineDrop() {
        const drop = document.getElementById('engine-drop'); if(!drop) return; drop.innerHTML = '';
        this.data.engines.forEach(eng => {
            const div = document.createElement('div'); div.className = 'engine-item';
            div.innerHTML = `<img alt="" style="display:none"> ${escapeHtml(eng.name)}`;
            const img = div.querySelector('img'); let iconUrl = eng.icon; if(!iconUrl) iconUrl = this.getIconUrl(eng.url.split('?')[0]); if(iconUrl) assetManager.loadImg(img, iconUrl);
            div.onclick = (e) => { e.stopPropagation(); this.data.settings.currEngine = eng.id; this.save(); this.updateEngineIcon(); drop.classList.remove('show'); };
            div.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); this.openEngineEdit(eng.id); };
            drop.appendChild(div);
        });
    }
    async fetchSuggestions(engineId, val) {
        const q = encodeURIComponent(val);
        if (engineId === 'google') {
            const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${q}`);
            const data = await res.json();
            return (Array.isArray(data) && Array.isArray(data[1])) ? data[1] : [];
        }
        if (engineId === 'bing') {
            const res = await fetch(`https://api.bing.com/osjson.aspx?query=${q}`);
            const data = await res.json();
            return (Array.isArray(data) && Array.isArray(data[1])) ? data[1] : [];
        }
        if (engineId === 'baidu') {
            const res = await fetch(`https://www.baidu.com/sugrec?prod=pc&wd=${q}&cb=callback`, {
                headers: { 'Accept': 'application/json, text/javascript, */*; q=0.01' }
            });
            const text = await res.text();
            const m = text.match(/callback\((\{[\s\S]*\})\)/);
            if (!m) return [];
            const data = JSON.parse(m[1]);
            return (data.g && Array.isArray(data.g)) ? data.g.map(item => item.q) : [];
        }
        return [];
    }
    sugg(d) {
        const b = document.getElementById('suggestions-box'); if(!b) return; b.innerHTML = '';
        this.state.suggIndex = -1;
        if(d.s && d.s.length) {
            const frag = document.createDocumentFragment();
            d.s.slice(0,6).forEach(t => {
                const div = document.createElement('div'); div.className = 'suggestion-item'; div.innerText = t;
                div.onclick = () => { document.getElementById('search-input').value = t; const eng = this.data.engines.find(x => x.id === this.data.settings.currEngine); window.open(eng.url.replace('%s', encodeURIComponent(t)), this.data.settings.linkTarget || '_self'); };
                frag.appendChild(div);
            });
            b.appendChild(frag); b.classList.add('active');
        } else b.classList.remove('active');
    }
    startClock() {
        this.updateClockDate();
        if (this._clockTimer) clearTimeout(this._clockTimer);
        const schedule = () => {
            const now = new Date();
            const delay = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 100;
            this._clockTimer = setTimeout(() => { this.updateClockDate(); schedule(); }, delay);
        };
        schedule();
    }
    highlightSugg(items) {
        const inp = document.getElementById('search-input');
        items.forEach((el, i) => {
            if(i === this.state.suggIndex) {
                el.style.background = 'var(--accent-color)'; el.style.color = '#000';
                if(inp) inp.value = el.innerText;
            } else {
                el.style.background = ''; el.style.color = '';
            }
        });
        if(this.state.suggIndex === -1 && inp) inp.value = this.state._origInput || '';
    }
    toggleLayoutEdit(enabled) { document.body.classList.toggle('layout-editing', enabled); document.querySelectorAll('.widget-block').forEach(el => el.draggable = enabled); }
    searchCity() {
        const q = document.getElementById('city-search').value; if(!q) return;
        fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1&language=zh&format=json`)
            .then(r=>r.json()).then(d => {
                if(d.results) { const c = d.results[0]; this.data.settings.weather = { city: c.name, lat: c.latitude, lon: c.longitude }; this.save(); this.getWeather(); } else alert('未找到');
            }).catch(() => alert('网络错误，请重试'));
    }
    getWeather() {
        const { lat, lon, city } = this.data.settings.weather;
        document.getElementById('curr-city-lbl').innerText = city;
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`)
            .then(r => r.json()).then(d => {
                const el = document.getElementById('weather');
                if(el && d.current_weather) {
                    const t = Math.round(d.current_weather.temperature); const c = d.current_weather.weathercode;
                    let i = '☀️'; if(c>3) i='☁️'; if(c>45) i='🌧️'; if(c>71) i='❄️';
                    el.innerHTML = `${i} ${t}°C <span style="opacity:0.6;margin-left:5px">${escapeHtml(city)}</span>`;
                }
            }).catch(() => { const el = document.getElementById('weather'); if(el) el.innerHTML = '<span>天气获取失败</span>'; });
    }

    openEditModal(id) {
        const item = this.data.shortcuts.find(i=>i.id===id);
        const cats = document.getElementById('item-cat'); cats.innerHTML = '';
        this.data.categories.forEach(c => { const opt = document.createElement('option'); opt.value = c.id; opt.textContent = c.name; cats.appendChild(opt); });
        document.getElementById('edit-id').value = item ? item.id : '';
        document.getElementById('item-name').value = item ? item.name : '';
        document.getElementById('item-url').value = item ? item.url : '';
        document.getElementById('item-icon').value = item ? item.icon : '';
        document.getElementById('item-svg-color').value = item ? (item.iconColor || '') : '';
        document.getElementById('item-svg-size').value = item ? (item.svgSize || 60) : 60;
        
        const loc = item ? item.loc : 'main';
        document.getElementById('chk-loc-main').checked = (loc === 'main' || loc === 'both');
        document.getElementById('chk-loc-ext').checked = (loc === 'extended' || loc === 'both');

        if(item) document.getElementById('item-cat').value = item.cat;
        document.getElementById('modal-shortcut').classList.add('active');
    }
    saveShortcut() {
        const id = document.getElementById('edit-id').value;
        const mainChk = document.getElementById('chk-loc-main').checked;
        const extChk = document.getElementById('chk-loc-ext').checked;
        let locVal = 'main';
        if(mainChk && extChk) locVal = 'both';
        else if(extChk) locVal = 'extended';
        else locVal = 'main'; 

        const item = {
            id: id || 's'+uid(),
            name: document.getElementById('item-name').value,
            url: document.getElementById('item-url').value,
            icon: document.getElementById('item-icon').value,
            iconColor: document.getElementById('item-svg-color').value,
            svgSize: document.getElementById('item-svg-size').value,
            cat: document.getElementById('item-cat').value,
            loc: locVal
        };
        if(!item.url) return;
        if(!item.url.startsWith('http') && !item.url.startsWith('ext://')) item.url = 'https://'+item.url;
        if(id) { const i = this.data.shortcuts.findIndex(x=>x.id===id); if(i > -1) this.data.shortcuts[i] = item; } else { this.data.shortcuts.push(item); }
        this.save(); this.renderShortcuts(); document.getElementById('modal-shortcut').classList.remove('active');
    }
    reorder(sid, tid) {
        const arr = this.data.shortcuts; const s = arr.findIndex(x=>x.id===sid); const t = arr.findIndex(x=>x.id===tid);
        if(s > -1 && t > -1) { const [mv] = arr.splice(s, 1); arr.splice(t, 0, mv); this.save(); this.renderShortcuts(); }
    }
    renderCatList() {
        const list = document.getElementById('cat-list-editor'); list.innerHTML = '';
        this.data.categories.forEach((c, idx) => {
            const d = document.createElement('div'); d.className = 'list-row';
            const isSvg = typeof c.icon === 'string' && c.icon.startsWith('<svg');
            let iconDisplay = isSvg ? sanitizeSvg(c.icon) : `<img alt="" style="display:none">`;
            d.innerHTML = `<div class="list-info">${iconDisplay} <span>${escapeHtml(c.name)}</span></div><div><button class="btn btn-secondary">编辑</button> <button class="btn btn-danger">×</button></div>`;
            if (!isSvg && c.icon) {
                const img = d.querySelector('img');
                if (img) assetManager.loadImg(img, c.icon);
            }
            d.querySelector('.btn-secondary').onclick = () => this.openCatEdit(c.id);
            d.querySelector('.btn-danger').onclick = () => this.delCat(idx);
            list.appendChild(d);
        });
        document.getElementById('btn-close-cats').onclick = () => document.getElementById('modal-cats').classList.remove('active');
        document.getElementById('btn-add-cat').onclick = () => this.openCatEdit(null);
    }
    openCatEdit(id) {
        document.getElementById('modal-cats').classList.remove('active'); document.getElementById('modal-cat-edit').classList.add('active');
        const cat = id ? this.data.categories.find(c=>c.id===id) : null;
        document.getElementById('cat-edit-id').value = cat ? cat.id : '';
        document.getElementById('cat-edit-name').value = cat ? cat.name : '';
        document.getElementById('cat-edit-icon').value = cat ? cat.icon : '';
        document.getElementById('btn-save-cat').onclick = () => this.saveCat();
    }
    saveCat() {
        const id = document.getElementById('cat-edit-id').value; const name = document.getElementById('cat-edit-name').value;
        const icon = document.getElementById('cat-edit-icon').value || '<svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="12" r="10"/></svg>';
        if(id) { const idx = this.data.categories.findIndex(c=>c.id===id); if(idx > -1) this.data.categories[idx] = { id, name, icon }; } else { this.data.categories.push({ id: 'c'+uid(), name, icon }); }
        this.save(); document.getElementById('modal-cat-edit').classList.remove('active'); this.renderCatList(); document.getElementById('modal-cats').classList.add('active'); this.renderExtendedTabs();
    }
    delCat(i) {
        if (this.data.categories.length <= 1) { alert('至少保留一个分类'); return; }
        if(!confirm('删除此分类?')) return;
        const removed = this.data.categories.splice(i, 1)[0];
        const fallback = this.data.categories[0].id;
        this.data.shortcuts.forEach(s => { if (s.cat === removed.id) s.cat = fallback; });
        if (this.state.catFilter === removed.id) this.state.catFilter = fallback;
        this.save(); this.renderCatList(); this.renderExtendedTabs(); this.renderShortcuts();
    }
    openEngineEdit(id) {
        document.getElementById('modal-engine').classList.add('active');
        const e = id ? this.data.engines.find(x => x.id === id) : null;
        document.getElementById('eng-id').value = e ? e.id : '';
        document.getElementById('eng-name').value = e ? e.name : '';
        document.getElementById('eng-url').value = e ? e.url : '';
        document.getElementById('eng-icon').value = e ? e.icon : '';
    }
    saveEngine() {
        const id = document.getElementById('eng-id').value;
        const obj = { id: id || 'eng'+uid(), name: document.getElementById('eng-name').value, url: document.getElementById('eng-url').value, icon: document.getElementById('eng-icon').value };
        if(id) { const i = this.data.engines.findIndex(x=>x.id===id); if(i > -1) this.data.engines[i] = obj; else this.data.engines.push(obj); } else this.data.engines.push(obj);
        this.save(); this.bindSearchEvents(); document.getElementById('modal-engine').classList.remove('active'); this.renderEngineList();
    }
    renderEngineList() {
        const list = document.getElementById('engine-list-editor'); list.innerHTML = '';
        this.data.engines.forEach((e, idx) => {
            const div = document.createElement('div'); div.className = 'list-row';
            div.innerHTML = `<div class="list-info"><img alt="" style="display:none"><span>${escapeHtml(e.name)}</span></div><div><button class="btn btn-secondary">编辑</button> <button class="btn btn-danger">×</button></div>`;
            const img = div.querySelector('img'); let iconUrl = e.icon; if(!iconUrl) iconUrl = this.getIconUrl(e.url.split('?')[0]); if(iconUrl) assetManager.loadImg(img, iconUrl);
            div.querySelector('.btn-secondary').onclick = () => this.openEngineEdit(e.id);
            div.querySelector('.btn-danger').onclick = () => this.delEngine(idx);
            list.appendChild(div);
        });
    }
    delEngine(idx) { this.data.engines.splice(idx, 1); this.save(); this.renderEngineList(); this.bindSearchEvents(); }
}

window.app = new NueTab();

// 监听 chrome.storage.local 中 pending 队列变化，实时同步 popup 添加的快捷方式
if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.nuetab_pending_shortcuts) {
      const next = changes.nuetab_pending_shortcuts.newValue;
      if (Array.isArray(next) && next.length) {
        window.app.syncFromStorage();
      }
    }
  });
}

// 监听来自 background 的消息
if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'addShortcut' && message.shortcut) {
      window.app.withStorageLock(async () => {
        const localUpdated = window.app.reloadLatestLocal();
        const res = window.app.addIncomingShortcut(message.shortcut);
        if (!res) { sendResponse({ success: false, message: '无效数据' }); return; }
        if (!res.duplicate) {
          await window.app.persistData(true);
        }
        const ack = chrome.runtime.sendMessage({ action: 'ackPendingShortcuts', urls: [res.item.url] });
        if (ack && ack.catch) ack.catch(() => {});
        if (!res.duplicate || localUpdated) {
          window.app.renderShortcuts();
          window.app.renderExtendedList();
        }
        sendResponse(res.duplicate ? { success: false, message: '已存在' } : { success: true });
      }).catch(() => sendResponse({ success: false, message: '保存失败' }));
    }
    return true;
  });
}

