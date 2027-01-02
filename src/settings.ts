import { assetManager } from './assets';
import type { AppContext } from './context';
import { THEME_PRESETS } from './presets';
import { isSafeCssColorValue } from './sanitize';
import { storageRepo, validateImportedJson } from './storage';
import type { Settings } from './types';
import { showConfirm, showToast } from './ui';

export class SettingsController {
  private themeApplySeq = 0;

  constructor(private ctx: AppContext) {}

  openTab(tabId: string): void {
    document.getElementById('modal-settings')?.classList.add('active');
    this.ctx.renderEngineList();
    void this.updateCacheStat();
    this.renderThemePresets();

    document.querySelectorAll('.sidebar-item').forEach((i) => i.classList.remove('active'));
    document.querySelectorAll('.settings-tab').forEach((t) => t.classList.remove('active'));

    const menuMap: Record<string, string> = {
      'tab-general': 'menu-gen',
      'tab-layout': 'menu-lay',
      'tab-style': 'menu-sty',
      'tab-engines': 'menu-eng',
      'tab-data': 'menu-dat',
      'tab-about': 'menu-abo',
    };
    const menuId = menuMap[tabId];
    if (menuId) document.getElementById(menuId)?.classList.add('active');
    const tab = document.getElementById(tabId);
    if (tab) {
      tab.classList.add('active');
      const titleEl = document.getElementById('settings-title');
      if (titleEl && tab.dataset.title) titleEl.textContent = tab.dataset.title;
    }
  }

  async updateCacheStat(): Promise<void> {
    const el = document.getElementById('cache-stat');
    if (!el) return;
    const count = await assetManager.count();
    el.textContent = `${count} 个项目`;
  }

  renderThemePresets(): void {
    const container = document.getElementById('theme-presets-list');
    if (!container) return;
    container.textContent = '';

    THEME_PRESETS.forEach((preset) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'preset-card';

      const swatch = document.createElement('span');
      swatch.className = 'preset-swatch';
      swatch.style.background = preset.preview;

      const label = document.createElement('span');
      label.className = 'preset-name';
      label.textContent = preset.name;

      card.append(swatch, label);
      card.onclick = async () => {
        Object.assign(this.ctx.data.settings, preset.settings);
        await this.ctx.save();
        await this.applyTheme();
        showToast(`已切换主题：${preset.name}`, 'success');
      };
      container.appendChild(card);
    });
  }

  async applyTheme(): Promise<void> {
    const s = this.ctx.data.settings;
    const r = document.documentElement;

    let tBg: string;
    let tText: string;
    let tSub: string;
    let tBord: string;
    let tInp: string;
    let tShadow: string;
    let tBlur: string;
    let tHover: string;

    if (s.searchStyle === 'light') {
      tBg = 'rgba(255, 255, 255, 0.9)';
      tText = '#000000';
      tSub = '#666666';
      tBord = 'rgba(0, 0, 0, 0.1)';
      tInp = 'rgba(0, 0, 0, 0.05)';
      tHover = 'rgba(0, 0, 0, 0.08)';
      tShadow = '0 10px 40px rgba(0,0,0,0.1)';
      tBlur = 'blur(0px)';
    } else if (s.searchStyle === 'glass') {
      tBg = 'rgba(30, 30, 30, 0.3)';
      tText = '#ffffff';
      tSub = 'rgba(255,255,255,0.7)';
      tBord = 'rgba(255, 255, 255, 0.1)';
      tInp = 'rgba(255, 255, 255, 0.05)';
      tHover = 'rgba(255, 255, 255, 0.15)';
      tShadow = '0 10px 40px rgba(0,0,0,0.3)';
      tBlur = 'blur(20px)';
    } else {
      tBg = 'rgba(22, 22, 22, 0.95)';
      tText = '#ffffff';
      tSub = '#aaaaaa';
      tBord = 'rgba(255, 255, 255, 0.08)';
      tInp = 'rgba(255, 255, 255, 0.04)';
      tHover = 'rgba(255, 255, 255, 0.08)';
      tShadow = '0 10px 50px rgba(0,0,0,0.5)';
      tBlur = 'blur(0px)';
    }

    r.style.setProperty('--accent-color', s.accentColor || '#00f2ea');
    r.style.setProperty('--cat-active-color', s.accentColor || '#00f2ea');
    r.style.setProperty('--theme-bg', tBg);
    r.style.setProperty('--theme-text', tText);
    r.style.setProperty('--theme-subtext', tSub);
    r.style.setProperty('--theme-border', tBord);
    r.style.setProperty('--theme-input-bg', tInp);
    r.style.setProperty('--theme-hover', tHover);
    r.style.setProperty('--theme-shadow', tShadow);
    r.style.setProperty('--theme-backdrop', tBlur);

    r.style.setProperty('--grid-cols', String(s.gridCols));
    r.style.setProperty('--icon-opacity', String(s.iconOpacity / 100));
    r.style.setProperty('--bg-blur', `${s.bgBlur}px`);
    r.style.setProperty('--widget-gap', `${s.widgetGap}vh`);
    r.style.setProperty('--grid-padding', `${s.gridPadding}px`);
    r.style.setProperty('--page-pad-h', `${s.pagePadH}vw`);
    r.style.setProperty('--time-color', s.timeColor);
    r.style.setProperty('--date-color', s.dateColor);
    r.style.setProperty('--weather-color', s.weatherColor);
    r.style.setProperty('--radius', `${s.searchRadius}px`);
    r.style.setProperty('--icon-radius', `${s.iconRadius}px`);

    const syncControls: Array<[string, keyof Settings]> = [
      ['bg-type', 'bgType'],
      ['bg-fit', 'bgFit'],
      ['bg-value', 'bgValue'],
      ['bg-blur', 'bgBlur'],
      ['page-pad-h', 'pagePadH'],
      ['widget-gap', 'widgetGap'],
      ['grid-padding', 'gridPadding'],
      ['grid-cols', 'gridCols'],
      ['nav-mode', 'navMode'],
      ['header-align', 'headerAlign'],
      ['search-style', 'searchStyle'],
      ['search-radius', 'searchRadius'],
      ['icon-radius', 'iconRadius'],
      ['icon-opacity', 'iconOpacity'],
      ['link-target', 'linkTarget'],
      ['icon-source-pattern', 'iconSource'],
      ['col-accent', 'accentColor'],
      ['col-time', 'timeColor'],
      ['col-date', 'dateColor'],
      ['col-weather', 'weatherColor'],
    ];

    for (const [id, key] of syncControls) {
      const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
      if (el) el.value = String(s[key] ?? '');
    }

    const syncRangeLabels: Array<[string, string]> = [
      ['val-bg-blur', `${s.bgBlur}px`],
      ['val-page-pad-h', `${s.pagePadH}vw`],
      ['val-widget-gap', `${s.widgetGap}vh`],
      ['val-grid-padding', `${s.gridPadding}px`],
      ['val-grid-cols', `${s.gridCols}`],
      ['val-search-radius', `${s.searchRadius}px`],
      ['val-icon-radius', `${s.iconRadius}px`],
      ['val-icon-opacity', `${s.iconOpacity}%`],
    ];
    for (const [id, text] of syncRangeLabels) {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    }

    const pickerAccent = document.getElementById('picker-accent') as HTMLInputElement | null;
    if (pickerAccent && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)) {
      pickerAccent.value = s.accentColor;
    }

    document.body.classList.toggle('hide-shortcut-labels', Boolean(s.hideShortcutLabels));
    const hideLabelsToggle = document.getElementById('hide-labels-toggle') as HTMLInputElement | null;
    if (hideLabelsToggle) hideLabelsToggle.checked = Boolean(s.hideShortcutLabels);

    const sugToggle = document.getElementById('search-sug') as HTMLInputElement | null;
    if (sugToggle) sugToggle.checked = s.searchSuggestions;
    const weatherToggle = document.getElementById('weather-show-toggle') as HTMLInputElement | null;
    if (weatherToggle) weatherToggle.checked = s.showWeather !== false;

    const bg = document.getElementById('bg-layer');
    const vid = document.getElementById('video-bg') as HTMLVideoElement | null;
    if (bg && vid) {
      const seq = ++this.themeApplySeq;
      const stopVideo = () => {
        vid.pause();
        vid.style.display = 'none';
        if (vid.hasAttribute('src')) {
          vid.removeAttribute('src');
          vid.load();
        }
      };

      bg.style.backgroundImage = 'none';
      bg.style.backgroundColor = '#050505';
      bg.style.backgroundPosition = 'center';
      bg.style.backgroundRepeat = s.bgFit === 'repeat' ? 'repeat' : 'no-repeat';
      bg.style.backgroundSize = s.bgFit === 'repeat' ? 'auto' : s.bgFit;

      if (s.bgType === 'color') {
        stopVideo();
        bg.style.background = isSafeCssColorValue(s.bgValue) && s.bgValue.trim() ? s.bgValue : '#111';
      } else if (s.bgType === 'image' && s.bgValue) {
        stopVideo();
        const resolved = await assetManager.resolveUrl(s.bgValue);
        if (seq !== this.themeApplySeq) return;
        if (resolved && !/[\r\n]/.test(resolved)) {
          const escaped = resolved.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          bg.style.backgroundImage = `url("${escaped}")`;
        }
      } else if (s.bgType === 'bing') {
        stopVideo();
        bg.style.backgroundImage =
          "url('https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN')";
      } else if (s.bgType === 'video' && s.bgValue) {
        const resolved = await assetManager.resolveUrl(s.bgValue);
        if (seq !== this.themeApplySeq) return;
        if (resolved) {
          if (vid.src !== resolved) {
            vid.src = resolved;
          }
          vid.style.display = 'block';
        } else {
          stopVideo();
        }
      } else {
        stopVideo();
      }
    }
  }

  updateSetting<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.ctx.data.settings[k] = v;
    void this.ctx.save();
    if (k === 'headerAlign' || k === 'showWeather') {
      this.ctx.renderLayout();
    } else {
      void this.applyTheme();
    }
  }

  bindEvents(): void {
    const bindSelect = <K extends keyof Settings>(id: string, prop: K) => {
      const el = document.getElementById(id) as HTMLSelectElement | HTMLInputElement | null;
      if (el) el.onchange = () => this.updateSetting(prop, el.value as Settings[K]);
    };

    const bindRange = <K extends keyof Settings>(id: string, prop: K, valId?: string, unit = '') => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (!el) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      el.oninput = () => {
        const num = Number(el.value);
        if (valId) {
          const valEl = document.getElementById(valId);
          if (valEl) valEl.textContent = `${num}${unit}`;
        }
        clearTimeout(timer);
        timer = setTimeout(() => this.updateSetting(prop, num as Settings[K]), 150);
      };
    };

    bindSelect('link-target', 'linkTarget');
    bindSelect('nav-mode', 'navMode');
    bindSelect('header-align', 'headerAlign');
    bindSelect('bg-type', 'bgType');
    bindSelect('bg-fit', 'bgFit');
    bindSelect('search-style', 'searchStyle');
    bindSelect('icon-source-pattern', 'iconSource');
    bindSelect('bg-value', 'bgValue');

    bindRange('bg-blur', 'bgBlur', 'val-bg-blur', 'px');
    bindRange('page-pad-h', 'pagePadH', 'val-page-pad-h', 'vw');
    bindRange('widget-gap', 'widgetGap', 'val-widget-gap', 'vh');
    bindRange('grid-padding', 'gridPadding', 'val-grid-padding', 'px');
    bindRange('grid-cols', 'gridCols', 'val-grid-cols', '');
    bindRange('search-radius', 'searchRadius', 'val-search-radius', 'px');
    bindRange('icon-radius', 'iconRadius', 'val-icon-radius', 'px');
    bindRange('icon-opacity', 'iconOpacity', 'val-icon-opacity', '%');

    const sugCheck = document.getElementById('search-sug') as HTMLInputElement | null;
    if (sugCheck) sugCheck.onchange = () => this.updateSetting('searchSuggestions', sugCheck.checked);
    const wthCheck = document.getElementById('weather-show-toggle') as HTMLInputElement | null;
    if (wthCheck) wthCheck.onchange = () => this.updateSetting('showWeather', wthCheck.checked);
    const hideLabelsCheck = document.getElementById('hide-labels-toggle') as HTMLInputElement | null;
    if (hideLabelsCheck) hideLabelsCheck.onchange = () => this.updateSetting('hideShortcutLabels', hideLabelsCheck.checked);

    const bindColor = (txtId: string, pickId: string, prop: 'accentColor' | 'timeColor' | 'dateColor' | 'weatherColor') => {
      const txt = document.getElementById(txtId) as HTMLInputElement | null;
      const pick = document.getElementById(pickId) as HTMLInputElement | null;
      if (txt) {
        txt.onchange = () => {
          if (!isSafeCssColorValue(txt.value)) {
            showToast('颜色格式不合法', 'error');
            txt.value = this.ctx.data.settings[prop];
            return;
          }
          this.updateSetting(prop, txt.value);
        };
      }
      if (pick) {
        pick.onchange = () => {
          if (txt) txt.value = pick.value;
          this.updateSetting(prop, pick.value);
        };
      }
    };
    bindColor('col-accent', 'picker-accent', 'accentColor');
    bindColor('col-time', 'picker-time', 'timeColor');
    bindColor('col-date', 'picker-date', 'dateColor');
    bindColor('col-weather', 'picker-weather', 'weatherColor');

    // 本地上传文件统一存入 IndexedDB，避免大文件撑爆存储配额
    const handleUpload = async (fileId: string, textId: string, isBg: boolean) => {
      const input = document.getElementById(fileId) as HTMLInputElement | null;
      const file = input?.files?.[0];
      if (!file) return;
      try {
        const refUrl = await assetManager.saveBlob(file, isBg ? 'bg' : 'icon');
        const textEl = document.getElementById(textId) as HTMLInputElement | null;
        if (textEl) textEl.value = refUrl;
        if (isBg) {
          this.ctx.data.settings.bgValue = refUrl;
          if (file.type.startsWith('video/')) {
            this.ctx.data.settings.bgType = 'video';
          } else if (this.ctx.data.settings.bgType !== 'image') {
            this.ctx.data.settings.bgType = 'image';
          }
          await this.ctx.save();
          await this.applyTheme();
        }
        await this.updateCacheStat();
        showToast('资源已保存到本地缓存', 'success');
      } catch {
        showToast('文件保存失败', 'error');
      } finally {
        if (input) input.value = '';
      }
    };

    const bindUpload = (btnId: string, fileId: string, textId: string, isBg: boolean) => {
      const btn = document.getElementById(btnId);
      const fileEl = document.getElementById(fileId);
      if (btn && fileEl) {
        btn.onclick = () => fileEl.click();
        fileEl.onchange = () => void handleUpload(fileId, textId, isBg);
      }
    };
    bindUpload('btn-upload-bg', 'bg-file', 'bg-value', true);
    bindUpload('btn-upload-icon', 'icon-file', 'item-icon', false);
    bindUpload('btn-upload-eng-icon', 'eng-file', 'eng-icon', false);
    bindUpload('btn-upload-cat-icon', 'cat-file', 'cat-edit-icon', false);

    const clearCacheBtn = document.getElementById('btn-clear-cache');
    if (clearCacheBtn) {
      clearCacheBtn.onclick = async () => {
        const ok = await showConfirm('清理后已上传的本地壁纸与图标缓存将被清除，确定继续吗？', {
          danger: true,
          confirmText: '清理',
        });
        if (!ok) return;
        await assetManager.clear();
        await this.updateCacheStat();
        await this.applyTheme();
        showToast('本地缓存已清理', 'success');
      };
    }

    const resetBtn = document.getElementById('btn-reset');
    if (resetBtn) {
      resetBtn.onclick = async () => {
        const ok = await showConfirm('确定要完全重置所有设置与快捷方式吗？此操作不可撤销。', {
          title: '完全重置',
          danger: true,
          confirmText: '确认重置',
        });
        if (!ok) return;
        this.ctx.data = await storageRepo.reset();
        await assetManager.clear();
        location.reload();
      };
    }

    const exportBtn = document.getElementById('btn-export');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const blob = new Blob([JSON.stringify(this.ctx.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'nuetab-backup.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('配置已导出', 'success');
      };
    }

    const importBtn = document.getElementById('btn-import');
    const importFile = document.getElementById('import-file') as HTMLInputElement | null;
    if (importBtn && importFile) {
      importBtn.onclick = () => importFile.click();
      importFile.onchange = () => {
        const file = importFile.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          try {
            const raw = JSON.parse(String(ev.target?.result || ''));
            const validated = validateImportedJson(raw);
            if (!validated) {
              showToast('无效的配置文件格式', 'error');
              return;
            }
            this.ctx.data = validated;
            await this.ctx.save({ replace: true });
            showToast('配置已导入，即将刷新', 'success');
            setTimeout(() => location.reload(), 500);
          } catch {
            showToast('配置文件解析失败', 'error');
          }
        };
        reader.readAsText(file);
        importFile.value = '';
      };
    }
  }
}
