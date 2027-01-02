import { assetManager } from './assets';
import type { AppContext } from './context';
import { isSafeHttpUrl, uid } from './sanitize';
import type { Engine } from './types';
import { showConfirm, showToast } from './ui';

const ENGINE_PREFIXES: Record<string, string> = {
  g: 'google',
  b: 'bing',
  bd: 'baidu',
};

const DIRECT_DOMAIN_RE = /^(localhost(:\d+)?|([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?)(\/[^\s]*)?$/i;

export type SearchResolution =
  | { type: 'url'; targetUrl: string }
  | { type: 'search'; engine: Engine; query: string }
  | null;

export function resolveSearchInput(
  rawInput: string,
  engines: Engine[],
  currentEngineId: string
): SearchResolution {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. 完整 http/https 网址直达
  if (!/\s/.test(trimmed) && isSafeHttpUrl(trimmed)) {
    return { type: 'url', targetUrl: trimmed };
  }

  // 2. 前缀临时切换搜索引擎（例如 "g typescript", "b firefox", "bd 天气"）
  const prefixMatch = trimmed.match(/^([a-z]{1,3})\s+(.+)$/i);
  if (prefixMatch) {
    const mappedId = ENGINE_PREFIXES[prefixMatch[1].toLowerCase()];
    if (mappedId) {
      const targetEngine = engines.find((e) => e.id === mappedId);
      if (targetEngine && isSafeHttpUrl(targetEngine.url)) {
        return { type: 'search', engine: targetEngine, query: prefixMatch[2].trim() };
      }
    }
  }

  // 3. 裸域名 / localhost 直达（例如 "github.com", "localhost:3000"）
  if (!/\s/.test(trimmed) && DIRECT_DOMAIN_RE.test(trimmed)) {
    const proto = trimmed.toLowerCase().startsWith('localhost') ? 'http://' : 'https://';
    return { type: 'url', targetUrl: `${proto}${trimmed}` };
  }

  const eng = engines.find((x) => x.id === currentEngineId) || engines[0];
  if (!eng || !isSafeHttpUrl(eng.url)) return null;
  return { type: 'search', engine: eng, query: trimmed };
}

export async function fetchSuggestions(engineId: string, query: string): Promise<string[]> {
  const q = encodeURIComponent(query);
  if (engineId === 'google') {
    const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${q}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) && Array.isArray(data[1]) ? (data[1] as string[]) : [];
  }
  if (engineId === 'bing') {
    const res = await fetch(`https://api.bing.com/osjson.aspx?query=${q}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) && Array.isArray(data[1]) ? (data[1] as string[]) : [];
  }
  if (engineId === 'baidu') {
    const res = await fetch(`https://www.baidu.com/sugrec?prod=pc&wd=${q}&cb=callback`, {
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const m = text.match(/callback\((\{[\s\S]*\})\)/);
    if (!m) return [];
    const data = JSON.parse(m[1]) as { g?: Array<{ q: string }> };
    return Array.isArray(data.g) ? data.g.map((item) => item.q) : [];
  }
  return [];
}

export class SearchController {
  constructor(private ctx: AppContext) {}

  bindSearchEvents(): void {
    const btn = document.getElementById('engine-select-btn');
    if (btn) {
      btn.onclick = (e) => {
        e.stopPropagation();
        document.getElementById('suggestions-box')?.classList.remove('active');
        document.getElementById('engine-drop')?.classList.toggle('show');
      };
      btn.oncontextmenu = (e) => {
        e.preventDefault();
        this.ctx.openEngineEdit(this.ctx.data.settings.currEngine);
      };
    }
    this.bindSearchInput();
    this.updateEngineIcon();
    this.renderEngineDrop();
  }

  bindSearchInput(): void {
    const inp = document.getElementById('search-input') as HTMLInputElement | null;
    if (!inp || inp.dataset.searchBound) return;
    inp.dataset.searchBound = '1';

    let timer: ReturnType<typeof setTimeout> | undefined;
    let reqSeq = 0;

    inp.addEventListener('input', () => {
      clearTimeout(timer);
      reqSeq++;
      if (!this.ctx.data.settings.searchSuggestions) {
        this.renderSuggestions([]);
        return;
      }
      const val = inp.value;
      if (!val) {
        this.renderSuggestions([]);
        return;
      }
      const seq = reqSeq;
      timer = setTimeout(() => {
        const curr = this.ctx.data.engines.find((x) => x.id === this.ctx.data.settings.currEngine);
        const engineId = curr ? curr.id : this.ctx.data.engines[0]?.id || 'baidu';
        const isStale = () => {
          const latest = this.ctx.data.engines.find((x) => x.id === this.ctx.data.settings.currEngine);
          const latestEngineId = latest ? latest.id : this.ctx.data.engines[0]?.id || 'baidu';
          return (
            seq !== reqSeq ||
            inp.value !== val ||
            latestEngineId !== engineId ||
            !this.ctx.data.settings.searchSuggestions
          );
        };
        fetchSuggestions(engineId, val)
          .then((list) => {
            if (isStale()) return;
            this.renderSuggestions(Array.isArray(list) ? list : []);
          })
          .catch(() => {
            if (isStale()) return;
            this.renderSuggestions([]);
          });
      }, 200);
    });

    inp.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      const box = document.getElementById('suggestions-box');
      const items = box ? Array.from(box.querySelectorAll<HTMLElement>('.suggestion-item')) : [];
      if (e.key === 'Tab') {
        e.preventDefault();
        if (this.ctx.data.engines.length > 1) {
          const currIdx = this.ctx.data.engines.findIndex((x) => x.id === this.ctx.data.settings.currEngine);
          const next = this.ctx.data.engines[(currIdx + 1) % this.ctx.data.engines.length];
          this.ctx.data.settings.currEngine = next.id;
          void this.ctx.save();
          this.updateEngineIcon();
          showToast(`搜索引擎：${next.name}`, 'info', 1400);
          if (inp.value.trim()) inp.dispatchEvent(new Event('input'));
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!items.length) return;
        if (this.ctx.state.suggIndex === -1) this.ctx.state.origInput = inp.value;
        this.ctx.state.suggIndex = Math.min(this.ctx.state.suggIndex + 1, items.length - 1);
        this.highlightSugg(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        this.ctx.state.suggIndex = Math.max(this.ctx.state.suggIndex - 1, -1);
        this.highlightSugg(items);
      } else if (e.key === 'Enter') {
        if (this.ctx.state.suggIndex >= 0 && items[this.ctx.state.suggIndex]) {
          items[this.ctx.state.suggIndex].click();
        } else {
          const resolved = resolveSearchInput(inp.value, this.ctx.data.engines, this.ctx.data.settings.currEngine);
          if (resolved?.type === 'url') {
            window.open(resolved.targetUrl, this.ctx.data.settings.linkTarget || '_self');
          } else if (resolved?.type === 'search') {
            window.open(
              resolved.engine.url.replace('%s', encodeURIComponent(resolved.query)),
              this.ctx.data.settings.linkTarget || '_self'
            );
          }
        }
        box?.classList.remove('active');
        this.ctx.state.suggIndex = -1;
      } else if (e.key === 'Escape') {
        box?.classList.remove('active');
        this.ctx.state.suggIndex = -1;
        inp.blur();
      }
    });
  }

  updateEngineIcon(): void {
    const eng =
      this.ctx.data.engines.find((e) => e.id === this.ctx.data.settings.currEngine) ||
      this.ctx.data.engines[0];
    const icon = document.getElementById('curr-engine-icon') as HTMLImageElement | null;
    if (!icon || !eng) return;
    const iconUrl = eng.icon || this.ctx.getIconUrl(eng.url.split('?')[0]);
    if (iconUrl) {
      assetManager.loadImg(icon, iconUrl);
    } else {
      icon.style.display = 'none';
    }
  }

  renderEngineDrop(): void {
    const drop = document.getElementById('engine-drop');
    if (!drop) return;
    drop.textContent = '';

    this.ctx.data.engines.forEach((eng) => {
      const div = document.createElement('div');
      div.className = 'engine-item';

      const img = document.createElement('img');
      img.alt = '';
      img.style.display = 'none';
      const label = document.createElement('span');
      label.textContent = eng.name;
      div.append(img, label);

      const iconUrl = eng.icon || this.ctx.getIconUrl(eng.url.split('?')[0]);
      if (iconUrl) assetManager.loadImg(img, iconUrl);

      div.onclick = (e) => {
        e.stopPropagation();
        this.ctx.data.settings.currEngine = eng.id;
        void this.ctx.save();
        this.updateEngineIcon();
        drop.classList.remove('show');
      };
      div.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.ctx.openEngineEdit(eng.id);
      };
      drop.appendChild(div);
    });
  }

  renderSuggestions(list: string[]): void {
    const box = document.getElementById('suggestions-box');
    if (!box) return;
    box.textContent = '';
    this.ctx.state.suggIndex = -1;

    if (list.length) {
      const frag = document.createDocumentFragment();
      list.slice(0, 6).forEach((text) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        div.textContent = text;
        div.onclick = () => {
          const inp = document.getElementById('search-input') as HTMLInputElement | null;
          if (inp) inp.value = text;
          const eng =
            this.ctx.data.engines.find((x) => x.id === this.ctx.data.settings.currEngine) ||
            this.ctx.data.engines[0];
          if (eng && isSafeHttpUrl(eng.url)) {
            window.open(
              eng.url.replace('%s', encodeURIComponent(text)),
              this.ctx.data.settings.linkTarget || '_self'
            );
          }
        };
        frag.appendChild(div);
      });
      box.appendChild(frag);
      box.classList.add('active');
    } else {
      box.classList.remove('active');
    }
  }

  private highlightSugg(items: HTMLElement[]): void {
    const inp = document.getElementById('search-input') as HTMLInputElement | null;
    items.forEach((el, i) => {
      if (i === this.ctx.state.suggIndex) {
        el.style.background = 'var(--accent-color)';
        el.style.color = '#000';
        if (inp) inp.value = el.textContent || '';
      } else {
        el.style.background = '';
        el.style.color = '';
      }
    });
    if (this.ctx.state.suggIndex === -1 && inp) {
      inp.value = this.ctx.state.origInput || '';
    }
  }

  openEngineEdit(id: string | null): void {
    document.getElementById('modal-engine')?.classList.add('active');
    const e = id ? this.ctx.data.engines.find((x) => x.id === id) : null;
    (document.getElementById('eng-id') as HTMLInputElement).value = e ? e.id : '';
    (document.getElementById('eng-name') as HTMLInputElement).value = e ? e.name : '';
    (document.getElementById('eng-url') as HTMLInputElement).value = e ? e.url : '';
    (document.getElementById('eng-icon') as HTMLInputElement).value = e ? e.icon : '';
  }

  saveEngine(): void {
    const id = (document.getElementById('eng-id') as HTMLInputElement).value;
    const name = (document.getElementById('eng-name') as HTMLInputElement).value.trim();
    const url = (document.getElementById('eng-url') as HTMLInputElement).value.trim();
    const icon = (document.getElementById('eng-icon') as HTMLInputElement).value.trim();
    if (!name || !url) {
      showToast('请填写引擎名称与搜索 URL', 'error');
      return;
    }
    if (!isSafeHttpUrl(url)) {
      showToast('搜索 URL 必须以 http:// 或 https:// 开头', 'error');
      return;
    }
    const obj = { id: id || `eng${uid()}`, name, url, icon };
    if (id) {
      const i = this.ctx.data.engines.findIndex((x) => x.id === id);
      if (i > -1) this.ctx.data.engines[i] = obj;
      else this.ctx.data.engines.push(obj);
    } else {
      this.ctx.data.engines.push(obj);
    }
    void this.ctx.save();
    this.bindSearchEvents();
    document.getElementById('modal-engine')?.classList.remove('active');
    this.renderEngineList();
    showToast('搜索引擎已保存', 'success');
  }

  renderEngineList(): void {
    const list = document.getElementById('engine-list-editor');
    if (!list) return;
    list.textContent = '';

    this.ctx.data.engines.forEach((e, idx) => {
      const div = document.createElement('div');
      div.className = 'list-row';

      const info = document.createElement('div');
      info.className = 'list-info';
      const img = document.createElement('img');
      img.alt = '';
      img.style.display = 'none';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = e.name;
      info.append(img, nameSpan);

      const iconUrl = e.icon || this.ctx.getIconUrl(e.url.split('?')[0]);
      if (iconUrl) assetManager.loadImg(img, iconUrl);

      const actions = document.createElement('div');
      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-secondary';
      editBtn.textContent = '编辑';
      editBtn.onclick = () => this.openEngineEdit(e.id);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger';
      delBtn.style.marginLeft = '6px';
      delBtn.textContent = '×';
      delBtn.onclick = () => void this.delEngine(idx);

      actions.append(editBtn, delBtn);
      div.append(info, actions);
      list.appendChild(div);
    });
  }

  private async delEngine(idx: number): Promise<void> {
    if (this.ctx.data.engines.length <= 1) {
      showToast('至少保留一个搜索引擎', 'error');
      return;
    }
    const ok = await showConfirm('确定删除此搜索引擎吗？', { danger: true, confirmText: '删除' });
    if (!ok) return;
    const [removed] = this.ctx.data.engines.splice(idx, 1);
    if (removed && this.ctx.data.settings.currEngine === removed.id) {
      this.ctx.data.settings.currEngine = this.ctx.data.engines[0].id;
    }
    await this.ctx.save();
    this.renderEngineList();
    this.bindSearchEvents();
    showToast('已删除搜索引擎', 'info');
  }
}
